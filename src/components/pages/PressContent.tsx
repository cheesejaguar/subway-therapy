const FACTS = [
  ["What it is", "A free, anonymous virtual sticky-note wall inspired by the original Subway Therapy project."],
  ["Original project by", "Matthew “Levee” Chavez, artist and educator, New York City."],
  ["Original project", "Began in 2016 in the Union Square subway station, New York City."],
  ["This site", "An independent, unofficial tribute. It is not Matthew Chavez’s official website."],
  ["Participation", "No account. One note per person per day. Text or drawing."],
  ["Affiliation", "Not affiliated with, endorsed by, or sponsored by the MTA or any transit agency."],
];

/** The words of the press page, shown on its own page and over the tunnel. */
export default function PressContent() {
  return (
    <article className="content-prose max-w-3xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <p className="eyebrow">Press kit</p>
      <h1>Subway Therapy, in a paragraph.</h1>
      <p className="lede">
        Subway Therapy is a public art project that invites people to write down
        what they are carrying and leave it for a stranger. It began in a New
        York City subway station in 2016. This site is an unofficial online
        tribute to it.
      </p>

      <h2>Boilerplate</h2>
      <p>
        Subway Therapy is an independent community art project founded by artist
        Matthew “Levee” Chavez. In 2016, Chavez set up a table in the Union Square
        subway station and invited passersby to write anonymous sticky notes
        about what they were feeling. The project became a global symbol of
        public grief, hope, and solidarity. This site is an unofficial online tribute
        to that ritual: anyone can leave one anonymous note per day, read notes from
        around the world, and share the ones that stay with them. It is not
        Chavez’s official website and is not affiliated with the MTA.
      </p>

      <h2>Fast facts</h2>
      <dl className="fact-list">
        {FACTS.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <h2>Founder</h2>
      <p>
        <strong>Matthew “Levee” Chavez</strong> is an artist, educator, and the
        founder of Subway Therapy. His work uses simple, participatory gestures
        to create room for honesty in public space. He is based in New York City.
      </p>

      <h2>Assets</h2>
      <p>
        You may use the share cards below in coverage of the project. Please do
        not alter the images or imply official affiliation with the MTA.
      </p>
      <ul>
        <li><a href="/api/og?format=wide" target="_blank" rel="noreferrer">Wide share card (1200 × 630)</a></li>
        <li><a href="/api/og?format=square" target="_blank" rel="noreferrer">Square share card (1080 × 1080)</a></li>
        <li><a href="/api/og?format=story" target="_blank" rel="noreferrer">Story share card (1080 × 1920)</a></li>
        <li><a href="/opengraph-image" target="_blank" rel="noreferrer">Default Open Graph image</a></li>
      </ul>

      <h2>Interview and media requests</h2>
      <p>
        For questions about this site or high-resolution assets, contact{" "}
        <a href="mailto:press@subwaytherapy.net">press@subwaytherapy.net</a>.
        Please include your outlet, deadline, and the angle you are pursuing. We
        do not speak for Matthew Chavez or arrange interviews with him.
      </p>

      <h2>Usage note</h2>
      <p>
        “Subway Therapy” refers to the project founded by Matthew Chavez. When
        covering this site, please describe it as an unofficial tribute to the
        project, independent of both Matthew Chavez and the MTA. Do not use MTA logos
        or transit marks in a way that suggests endorsement.
      </p>
    </article>
  );
}
