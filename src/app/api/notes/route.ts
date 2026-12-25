import { wallToWorld } from "@/tunnel/dims";
import { onFixture } from "@/tunnel/world/fixtures";
import { NextRequest, NextResponse } from "next/server";
import { api, internal } from "../../../../convex/_generated/api";
import {
  getConvexAdminClient,
  getConvexClient,
  isConvexAdminConfigured,
  isConvexConfigured,
} from "@/lib/convex";
import {
  createNote as createNoteInMemory,
  getNotesInViewport as getNotesInViewportInMemory,
  getAllNotes as getAllNotesInMemory,
  findAvailablePosition,
  initializeSampleNotes,
} from "@/lib/storage";
import {
  getOrCreateSessionId,
  getSessionCookieConfig,
  canUserPostNote,
  recordNoteSubmission,
  reserveNoteSubmission,
  getNoteSubmissionCookieConfig,
  type SubmissionReservation,
} from "@/lib/session";
import { uploadNoteImage, deleteNoteImage } from "@/lib/blob";
import {
  StickyNote,
  ViewportBounds,
  ConvexNote,
  buildSearchText,
  mapConvexNote,
  toPublicStickyNote,
  clampNoteToWall,
  WALL_CONFIG,
  getMaxOverlapWithNotes,
  MAX_OVERLAP_PERCENTAGE,
} from "@/lib/types";
import { moderateImage, moderateText } from "@/lib/moderation";
import { validateCreateNoteRequest } from "@/lib/validation";
import { checkPostAttemptRateLimit } from "@/lib/abuse";
import { noStoreJson } from "@/lib/http";

// The POST path can wait on an AI moderation round-trip.
export const maxDuration = 60;

// Public note reads are immutable-ish (they change only when moderation
// approves or removes a note), so let the CDN absorb repeat viewport
// fetches. The client requests tile-aligned integer bounds specifically so
// these URLs repeat across users and pans. The SWR window bounds how long a
// moderation takedown can stay visible on a CDN edge.
const PUBLIC_CACHE_CONTROL = "public, s-maxage=30, stale-while-revalidate=120";

// Reject clearly oversized bodies before buffering/parsing them. The image
// limit is 500KB decoded, ~667KB as base64, plus JSON envelope headroom.
const MAX_REQUEST_BYTES = 800_000;

// Public reads are viewport reads. A whole-wall request is bounded so a
// single caller cannot ask the database for every note ever posted.
const MAX_PUBLIC_RANGE_WIDTH = 20_000;
const MAX_PUBLIC_NOTES = 500;

// Initialize sample notes on first request (for dev mode only)
let initialized = false;

function parseViewportBounds(request: NextRequest): {
  bounds?: ViewportBounds;
  error?: string;
} {
  const searchParams = request.nextUrl.searchParams;
  const minX = searchParams.get("minX");
  const maxX = searchParams.get("maxX");
  const minY = searchParams.get("minY");
  const maxY = searchParams.get("maxY");

  if (!minX && !maxX && !minY && !maxY) {
    return {};
  }

  if (!minX || !maxX || !minY || !maxY) {
    return { error: "All viewport bounds are required" };
  }

  const parsedBounds: ViewportBounds = {
    minX: Number(minX),
    maxX: Number(maxX),
    minY: Number(minY),
    maxY: Number(maxY),
  };

  const invalid = Object.values(parsedBounds).some((value) => !Number.isFinite(value));
  if (invalid) {
    return { error: "Invalid viewport bounds" };
  }

  return { bounds: parsedBounds };
}

// Legacy notes created before coordinate validation can be stored outside
// the wall. The Convex range query filters on STORED coordinates, so when a
// requested region touches a wall edge, stretch that side far past the edge
// — otherwise out-of-bounds strays would never be returned and their
// clamp-on-read (clampNoteToWall) could never run.
function widenEdgeBounds(bounds: ViewportBounds): ViewportBounds {
  const overshoot = WALL_CONFIG.wallWidth;
  return {
    minX: bounds.minX <= 0 ? -overshoot : bounds.minX,
    maxX: bounds.maxX >= WALL_CONFIG.wallWidth ? WALL_CONFIG.wallWidth + overshoot : bounds.maxX,
    minY: bounds.minY <= 0 ? -overshoot : bounds.minY,
    maxY: bounds.maxY >= WALL_CONFIG.wallHeight ? WALL_CONFIG.wallHeight + overshoot : bounds.maxY,
  };
}

// Query approved notes in a bounds rectangle from Convex, preferring the
// indexed range query and falling back to the legacy full-scan functions so
// a deployment skew between Next and Convex never breaks reads.
async function queryConvexNotesInBounds(bounds: ViewportBounds): Promise<ConvexNote[]> {
  const convex = getConvexClient();
  try {
    return (await convex.query(api.notes.getApprovedNotesInRange, {
      minX: bounds.minX,
      maxX: bounds.maxX,
      minY: bounds.minY,
      maxY: bounds.maxY,
    })) as ConvexNote[];
  } catch (rangeError) {
    console.warn(
      "getApprovedNotesInRange unavailable, falling back to legacy query:",
      rangeError
    );
    return (await convex.query(api.notes.getNotesInViewport, {
      minX: bounds.minX,
      maxX: bounds.maxX,
      minY: bounds.minY,
      maxY: bounds.maxY,
    })) as ConvexNote[];
  }
}

export async function GET(request: NextRequest) {
  const { bounds, error } = parseViewportBounds(request);
  if (error) {
    return noStoreJson({ error }, 400);
  }
  if (bounds && bounds.maxX - bounds.minX > MAX_PUBLIC_RANGE_WIDTH) {
    return noStoreJson(
      {
        error: `Viewport range is too wide. Request at most ${MAX_PUBLIC_RANGE_WIDTH}px at a time.`,
      },
      400
    );
  }

  try {
    let notes: StickyNote[];

    if (isConvexConfigured()) {
      // An unbounded request means the whole wall.
      const effectiveBounds: ViewportBounds = bounds ?? {
        minX: 0,
        maxX: WALL_CONFIG.wallWidth,
        minY: 0,
        maxY: WALL_CONFIG.wallHeight,
      };
      const convexNotes = await queryConvexNotesInBounds(
        widenEdgeBounds(effectiveBounds)
      );
      notes = convexNotes.map(mapConvexNote);
    } else {
      // Fall back to in-memory storage for development
      if (!initialized) {
        initializeSampleNotes();
        initialized = true;
      }

      if (bounds) {
        notes = await getNotesInViewportInMemory(bounds);
      } else {
        notes = await getAllNotesInMemory();
      }
    }

    const publicNotes = notes
      .filter((note) => note.moderationStatus === "approved")
      .map(toPublicStickyNote)
      .slice(0, MAX_PUBLIC_NOTES);

    return NextResponse.json(
      { notes: publicNotes, hasMore: notes.length > publicNotes.length },
      { headers: { "Cache-Control": PUBLIC_CACHE_CONTROL } }
    );
  } catch (routeError) {
    console.error("Error fetching notes:", routeError);
    return noStoreJson({ error: "Failed to fetch notes" }, 500);
  }
}

export async function POST(request: NextRequest) {
  let uploadedImageUrl: string | null = null;
  let reservation: SubmissionReservation | null = null;

  try {
    const postRateLimit = await checkPostAttemptRateLimit();
    if (!postRateLimit.allowed) {
      return noStoreJson(
        {
          error: "Too many attempts. Please wait before trying again.",
          retryAfterMs: postRateLimit.retryAfterMs,
        },
        429
      );
    }

    const sessionId = await getOrCreateSessionId();

    // Check if user can post
    const postCheck = await canUserPostNote();
    if (!postCheck.canPost) {
      return noStoreJson(
        {
          error: postCheck.reason,
          timeUntilNextPost: postCheck.timeUntilNextPost,
        },
        429
      );
    }

    // Refuse clearly oversized bodies before buffering them.
    const contentLength = Number(request.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
      return noStoreJson(
        { error: "Request too large. Please keep images under 500KB." },
        413
      );
    }

    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return noStoreJson({ error: "Invalid JSON body" }, 400);
    }

    const validation = validateCreateNoteRequest(payload);
    if (!validation.ok) {
      return noStoreJson({ error: validation.error }, 400);
    }
    const body = validation.value;

    // Vercel adds the visitor's country at the edge. It is coarse (country,
    // never city or IP) and only used to show how far the wall reaches.
    const countryHeader = request.headers.get("x-vercel-ip-country")?.trim().toUpperCase();
    const countryCode =
      countryHeader && /^[A-Z]{2}$/.test(countryHeader) ? countryHeader : undefined;

    // Fail fast on server misconfiguration before doing any paid work.
    const convexConfigured = isConvexConfigured();
    if (convexConfigured && !isConvexAdminConfigured()) {
      return noStoreJson(
        { error: "Server configuration error: missing Convex admin credentials" },
        503
      );
    }

    const position =
      body.x != null && body.y != null
        ? { x: body.x, y: body.y }
        : findAvailablePosition();

    // Doors and vents are part of the wall too.
    if (body.x != null && body.y != null) {
      const at = wallToWorld(position.x, position.y);
      if (onFixture(at.x, at.y)) {
        return noStoreJson(
          { error: "There’s a door or a vent there. Please choose a different spot." },
          400
        );
      }
    }

    // Validate overlap BEFORE uploading or moderating, so a rejected
    // placement costs neither blob storage nor AI tokens.
    if (body.x != null && body.y != null) {
      // Get nearby notes to check overlap
      const checkBounds: ViewportBounds = {
        minX: position.x - WALL_CONFIG.noteWidth * 2,
        maxX: position.x + WALL_CONFIG.noteWidth * 2,
        minY: position.y - WALL_CONFIG.noteHeight * 2,
        maxY: position.y + WALL_CONFIG.noteHeight * 2,
      };

      // Overlap validation is best-effort: a transient failure to read
      // nearby notes should not block the user from placing their note.
      let nearbyNotes: Array<{ x: number; y: number }> | null = null;

      try {
        // Clamp stored coordinates the same way rendering does, so overlap
        // is validated against where notes are DISPLAYED.
        if (convexConfigured) {
          const convexNotes = await queryConvexNotesInBounds(checkBounds);
          nearbyNotes = convexNotes.map((n) => clampNoteToWall({ x: n.x, y: n.y }));
        } else {
          const allNotes = await getAllNotesInMemory();
          nearbyNotes = allNotes
            .filter(
              (n) =>
                n.x >= checkBounds.minX &&
                n.x <= checkBounds.maxX &&
                n.y >= checkBounds.minY &&
                n.y <= checkBounds.maxY
            )
            .map((n) => clampNoteToWall({ x: n.x, y: n.y }));
        }
      } catch (overlapError) {
        console.error(
          "Overlap check failed, skipping overlap validation:",
          overlapError
        );
      }

      if (nearbyNotes) {
        const maxOverlap = getMaxOverlapWithNotes(position.x, position.y, nearbyNotes);

        if (maxOverlap > MAX_OVERLAP_PERCENTAGE) {
          return noStoreJson(
            {
              error: `Note placement would overlap too much with existing notes (${Math.round(maxOverlap * 100)}% overlap, max allowed is ${Math.round(MAX_OVERLAP_PERCENTAGE * 100)}%). Please choose a different location.`,
            },
            400
          );
        }
      }
    }

    // Atomically claim the reporter's daily slot BEFORE any paid work.
    // canUserPostNote() above is a cheap early check, but only this
    // reservation is race-free under concurrent posts.
    reservation = await reserveNoteSubmission();
    if (!reservation.reserved) {
      return noStoreJson(
        {
          error: "Only one note per person per day!",
          timeUntilNextPost: reservation.timeUntilNextPost,
        },
        429
      );
    }

    // Generate note ID
    const noteId = crypto.randomUUID();

    // Drawing uploads and AI moderation are independent, so run them
    // concurrently. Text notes skip Blob entirely and go straight to text
    // moderation. Both moderators degrade to pending, never throw.
    let moderationStatus: "pending" | "approved" | "rejected" = "pending";
    let moderationReason = "";
    const confidenceThreshold = 0.8;

    if (body.kind === "text") {
      const moderation = await moderateText(body.text ?? "").catch(
        (moderationError) => {
          console.error("AI text moderation failed, defaulting to pending:", moderationError);
          return {
            approved: false,
            reason: "",
            confidence: 0,
            inputTokens: 0,
            outputTokens: 0,
          };
        }
      );
      if (moderation.confidence >= confidenceThreshold) {
        moderationStatus = moderation.approved ? "approved" : "rejected";
        moderationReason = moderation.reason;
      }
      console.log("AI text moderation:", {
        noteId,
        decision: moderationStatus,
        confidence: moderation.confidence,
        reason: moderation.reason,
        tokens: { input: moderation.inputTokens, output: moderation.outputTokens },
      });
    } else {
      try {
        const [uploadResult, moderation] = await Promise.all([
          uploadNoteImage(body.imageData!, noteId),
          moderateImage(body.imageData!).catch((moderationError) => {
            console.error(
              "AI moderation failed, defaulting to pending:",
              moderationError
            );
            return {
              approved: false,
              reason: "",
              confidence: 0,
              inputTokens: 0,
              outputTokens: 0,
            };
          }),
        ]);
        uploadedImageUrl = uploadResult;

        if (moderation.confidence >= confidenceThreshold) {
          moderationStatus = moderation.approved ? "approved" : "rejected";
          moderationReason = moderation.reason;
        }

        console.log("AI Moderation:", {
          noteId,
          decision: moderationStatus,
          confidence: moderation.confidence,
          reason: moderation.reason,
          tokens: { input: moderation.inputTokens, output: moderation.outputTokens },
        });
      } catch (uploadError) {
        console.error("Failed to upload image:", uploadError);
        await reservation.release();
        return noStoreJson({ error: "Failed to upload image" }, 500);
      }

      if (!uploadedImageUrl) {
        await reservation.release();
        return noStoreJson({ error: "Failed to upload image" }, 500);
      }
    }

    const rotation = Math.random() * 6 - 3;
    const createdAt = new Date().toISOString();
    const imageUrl = uploadedImageUrl ?? "";
    const searchText = buildSearchText({
      text: body.text,
      caption: body.caption,
      altText: body.altText,
      color: body.color,
    });

    if (convexConfigured) {
      try {
        const convex = getConvexAdminClient();
        await convex.mutation(internal.notes.createNote, {
          visibleId: noteId,
          imageUrl,
          color: body.color,
          x: position.x,
          y: position.y,
          rotation,
          createdAt,
          moderationStatus,
          flagCount: 0,
          sessionId,
          kind: body.kind,
          text: body.text,
          caption: body.caption,
          altText: body.altText,
          reactionCount: 0,
          reactionCounts: { heart: 0, hug: 0, strength: 0, metoo: 0 },
          countryCode,
          searchText,
        });
      } catch (convexError) {
        console.error("Convex createNote mutation failed:", convexError);
        if (uploadedImageUrl) {
          await deleteNoteImage(uploadedImageUrl);
        }
        await reservation.release();
        return noStoreJson({ error: "Failed to save note. Please try again." }, 502);
      }
    } else {
      const note: StickyNote = {
        id: noteId,
        imageUrl,
        color: body.color,
        x: position.x,
        y: position.y,
        rotation,
        createdAt,
        moderationStatus,
        flagCount: 0,
        sessionId,
        kind: body.kind,
        text: body.text,
        caption: body.caption,
        altText: body.altText,
        reactionCount: 0,
        reactionCounts: { heart: 0, hug: 0, strength: 0, metoo: 0 },
        countryCode,
        searchText,
      };
      await createNoteInMemory(note);
    }

    // A rejected note should not burn the daily ritual. Return the slot so the
    // person can try again with a different message; pending/approved notes
    // spend it as usual.
    const reservationMode = reservation.mode;
    if (moderationStatus === "rejected") {
      await reservation.release();
      reservation = null;
    } else {
      // The note now exists, so the daily slot is spent for good: clear the
      // reservation handle so a later incidental error can't roll it back.
      reservation = null;

      // Under deployment skew the atomic reservation isn't available; fall
      // back to recording the submission after success.
      if (reservationMode === "legacy") {
        await recordNoteSubmission();
      }
    }

    // Generate appropriate message based on moderation status
    let message: string;
    if (moderationStatus === "approved") {
      message = "Note posted and approved! It's now visible on the wall.";
    } else if (moderationStatus === "rejected") {
      message = `Note was not approved: ${
        moderationReason || "Content does not meet community guidelines."
      }`;
    } else {
      message = "Note posted! It will be visible to others after moderation.";
    }

    // Create response and set cookies on it. The full note payload lets the
    // client show the poster's own note immediately even though public GETs
    // are CDN-cached for a short window.
    const response = noStoreJson({
      success: true,
      note: {
        id: noteId,
        imageUrl,
        color: body.color,
        x: position.x,
        y: position.y,
        rotation,
        createdAt,
        moderationStatus,
        flagCount: 0,
        kind: body.kind,
        text: body.text,
        caption: body.caption,
        altText: body.altText,
        reactionCount: 0,
        reactionCounts: { heart: 0, hug: 0, strength: 0, metoo: 0 },
      },
      message,
      canPostAgain: moderationStatus === "rejected",
    });

    // Set session cookie on response
    const sessionCookie = getSessionCookieConfig(sessionId);
    response.cookies.set(sessionCookie.name, sessionCookie.value, sessionCookie.options);

    // Record the submission cookie only when the daily slot was actually
    // spent. A rejected note keeps the ritual available.
    if (moderationStatus !== "rejected") {
      const submissionCookie = getNoteSubmissionCookieConfig();
      response.cookies.set(
        submissionCookie.name,
        submissionCookie.value,
        submissionCookie.options
      );
    }

    return response;
  } catch (routeError) {
    if (uploadedImageUrl) {
      await deleteNoteImage(uploadedImageUrl);
    }
    if (reservation?.reserved) {
      await reservation.release();
    }

    console.error("Error creating note:", routeError);
    return noStoreJson({ error: "Failed to create note" }, 500);
  }
}
