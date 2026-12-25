import type { ReactNode } from "react";
import AboutContent from "@/components/pages/AboutContent";
import GuidelinesContent from "@/components/pages/GuidelinesContent";
import PressContent from "@/components/pages/PressContent";
import type { Page } from "@/tunnel/world/posters";

/** Rendered on the server and handed to the tunnel, so opening one is instant. */
export const tunnelPages = (): Record<Page, ReactNode> => ({ about: <AboutContent />, guidelines: <GuidelinesContent />, press: <PressContent /> });
