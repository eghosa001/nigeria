import type { Metadata } from "next";
import Link from "@/components/canonical-link";
import { EntertainmentArtwork } from "@/components/entertainment-artwork";
import { ServiceSearch } from "@/components/search";
import { getCurrentHomeSocialTrends } from "@/data/home-social-trends";
import { entertainmentTitles, getFeaturedCast } from "@/lib/entertainment";
import { selectRecentHomeMovies } from "@/lib/home-movie-highlights";
import { releaseItems } from "@/lib/entertainment-extras";
import { homeTravelHighlights } from "@/lib/home-travel-highlights";
import { governmentOpportunities, privateOpportunities } from "@/lib/jobs";
import { getEffectiveJobStatus } from "@/lib/job-runtime";

export const metadata: Metadata = {
  title: "Nigerian Movies, Services, Travel & Jobs",
  description: "Discover Nigerian movies, practical service guidance, places to explore across Nigeria, and verified jobs and careers.",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "MyNigeriaGuide",
    title: "Nigerian Movies, Services, Travel & Jobs",
    description: "Discover Nigerian movies, practical service guidance, places to explore across Nigeria, and verified jobs and careers.",
    url: "https://mynigeriaguide.com/",
  },
};

// Public-only homepage: cache rendered HTML/RSC for five minutes at the edge.
// Recruitment statuses still refresh automatically without a redeploy; no
// user/session data or admin records are rendered into this shared page.
export const revalidate = 300;

const quickServices = [
  { label: "JAMB profile code and recovery", href: "/services/jamb-profile-code" },
  { label: "NYSC senate list checker", href: "/services/nysc-senate-list" },
  { label: "WAEC result checker", href: "/services/waec-check-result" },
  { label: "ICAN professional exams", href: "/services/ican-professional-exam-registration" },
  { label: "MTN SIM replacement", href: "/services/mtn-sim-swap-replacement" },
  { label: "NECO results", href: "/topics/neco" },
  { label: "NELFUND", href: "/topics/nelfund" },
  { label: "NIN services", href: "/topics/nin-corrections" },
  { label: "BVN services", href: "/topics/bvn" },
  { label: "CAC registration", href: "/topics/cac-business" },
  { label: "ECOWAS certificate", href: "/services/ecowas-travel-certificate" },
  { label: "Passport application tracking", href: "/services/passport-application-tracking" },
  { label: "Police character certificate", href: "/services/police-character-certificate" },
  { label: "AEDC MAP meter refund", href: "/services/aedc-map-refund" },
  { label: "Pension & RSA", href: "/topics/pension-services-nigeria" },
  { label: "Foreign visas", href: "/categories/foreign-visas" },
];

// Homepage previews feature distinct employers, not three programmes from
// the same recruiter. The full jobs directory still lists all verified roles.
function uniqueRecruiters<T extends { organization: string }>(items: T[]) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const name = item.organization.trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
    if (seen.has(name)) return false;
    seen.add(name);
    return true;
  });
}

export default function HomePage() {
  const socialTrends = getCurrentHomeSocialTrends();
  // Recent verified films lead the homepage. Classics remain browsable by year.
  const movieHighlights = selectRecentHomeMovies(entertainmentTitles, releaseItems);

  // Curated homepage links never need the full Tour editorial catalogue.
  const travelHighlights = homeTravelHighlights;

  const activeGovernmentOpportunities = governmentOpportunities.filter(
    (item) => ["open", "screening", "training"].includes(getEffectiveJobStatus(item)),
  );
  const openGovernmentHighlights = uniqueRecruiters(
    activeGovernmentOpportunities
      .filter((item) => getEffectiveJobStatus(item) === "open")
      .sort((a, b) => (a.deadline ?? "9999-12-31").localeCompare(b.deadline ?? "9999-12-31")),
  ).slice(0, 3);
  const featuredOrganizations = new Set(
    openGovernmentHighlights.map((item) => item.organization.trim().toLocaleLowerCase("en")),
  );
  const secondaryGovernmentHighlights = uniqueRecruiters(
    activeGovernmentOpportunities.filter(
      (item) => !featuredOrganizations.has(item.organization.trim().toLocaleLowerCase("en")),
    ),
  ).slice(0, 2);
  const activeGovernmentCount = activeGovernmentOpportunities.length;

  return (
    <>
      <section className="minimal-home-hero">
        <div className="container minimal-home-hero-inner">
          <div className="minimal-home-copy">
            <span className="eyebrow">MyNigeriaGuide</span>
            <h1>Nigerian movies, services, travel and jobs — made easier.</h1>
            <p>Watch Nigerian movies, handle essential services, find verified career opportunities, and discover places worth going.</p>
            <form className="mng-hero-search" method="get" action="/search" role="search">
              <input
                id="mng-home-search"
                name="q"
                type="search"
                placeholder="Search a film, service, place or opportunity…"
                aria-label="Search MyNigeriaGuide"
                required
              />
              <button type="submit">Search</button>
            </form>
            <p className="mng-hero-trust">Official sources where available · Clear next steps · Designed for mobile</p>
          </div>

          <aside className="mng-home-cover" aria-label="Discover more about MyNigeriaGuide">
            <div className="mng-cover-kicker"><span>The Nigeria edition</span><span>Est. for the curious</span></div>
            <div className="mng-cover-art" aria-hidden="true">
              <span className="mng-cover-initial">N</span>
              <div>
                <small>Made for curiosity</small>
                <strong>What&apos;s next?</strong>
              </div>
            </div>
            <div className="mng-cover-caption">
              <strong>A country of stories. A place for answers.</strong>
              <p>From cinema and culture to the practical details of everyday life, explore Nigeria with a clearer sense of direction.</p>
              <Link href="/features">See what you can do here ↗</Link>
            </div>
          </aside>

          <nav className="home-paths" aria-label="Start with MyNigeriaGuide">
            <Link href="/entertainment/movies" prefetch={false} className="home-path home-path-movies">
              <span>Watch</span>
              <strong>Movies</strong>
              <small>Find Nigerian films and official places to watch.</small>
            </Link>
            <Link href="/services" prefetch={false} className="home-path home-path-services">
              <span>Do</span>
              <strong>Services</strong>
              <small>Clear steps for documents, applications and everyday processes.</small>
            </Link>
            <Link href="/explore" prefetch={false} className="home-path home-path-tour">
              <span>Go</span>
              <strong>Tour Nigeria</strong>
              <small>Discover cities, places, food, stays and practical trip details.</small>
            </Link>
            <Link href="/jobs" prefetch={false} className="home-path home-path-jobs">
              <span>Work</span>
              <strong>Jobs & Careers</strong>
              <small>Track verified recruitment, deadlines, graduate programmes and employer career routes.</small>
            </Link>
          </nav>
        </div>
      </section>

      {socialTrends.length > 0 && (
      <section className="home-trending-strip" aria-labelledby="home-trending-title">
        <div className="container">
          <div className="home-trending-heading">
            <div>
              <span className="eyebrow">Trending now</span>
              <h2 id="home-trending-title">Current stories with verified momentum.</h2>
            </div>
            <Link href="/latest">See all latest updates →</Link>
          </div>
          <div className="home-trending-links">
            {socialTrends.map((trend) => (
              <Link href={trend.href} key={trend.href}>
                <span>{trend.pillar}</span>
                <strong>{trend.title}</strong>
              </Link>
            ))}
          </div>
        </div>
      </section>
      )}

      <section className="feature-quickstart" aria-label="Useful things you can do">
        <div className="container feature-quickstart-inner">
          <strong>Discover what you can do here</strong>
          <div className="feature-quickstart-links">
            <Link href="/entertainment/people">Browse movie casts</Link>
            <Link href="/saved">Watch &amp; save guides</Link>
            <Link href="/jobs#opportunities">Follow job searches</Link>
            <Link href="/explore/trip-planner">Plan a trip budget</Link>
            <Link href="/features">See all features →</Link>
          </div>
        </div>
      </section>

      <section className="minimal-home-section minimal-home-movies" aria-labelledby="home-movies-title">
        <div className="container">
          <div className="minimal-section-heading">
            <div>
              <span className="eyebrow">Movies</span>
              <h2 id="home-movies-title">Recent Nigerian movies worth discovering.</h2>
            </div>
            <Link href="/entertainment/movies">Browse movies →</Link>
          </div>

          <form className="section-quick-search" action="/entertainment/movies#curated-movies" method="get" role="search">
            <label>
              <span>Search movies & entertainment</span>
              <input type="search" name="q" placeholder="Movie, actor, genre or language…" />
            </label>
            <button type="submit">Search movies</button>
          </form>

          <div className="minimal-movie-row">
            {movieHighlights.map((title) => (
              <article className="minimal-movie-card movie-card-clickable" key={title.slug}>
                <Link className="movie-card-hitarea" href={"/entertainment/movies/" + title.slug} aria-label={"View details for " + title.title} />
                <Link href={"/entertainment/movies/" + title.slug}>
                  <EntertainmentArtwork title={title} showSourceLink={false} />
                </Link>
                <div className="minimal-movie-card-copy">
                  <h3><Link href={"/entertainment/movies/" + title.slug}>{title.title}</Link></h3>
                  <p>{title.year} · {getFeaturedCast(title).slice(0, 2).join(" · ")}</p>
                </div>
              </article>
            ))}
          </div>

          <div className="minimal-inline-links">
            <Link href="/entertainment/youtube">Latest free YouTube films</Link>
            <Link href="/entertainment/releases">New &amp; upcoming</Link>
            <Link href="/entertainment/cinemas">Cinemas</Link>
            <Link href="/entertainment/people">Nollywood actors &amp; filmmakers</Link>
            <Link href="/entertainment/movies/oversabi-aunty">Oversabi Aunty cast &amp; viewing</Link>
            <Link href="/entertainment/movies/millionaire-until-morning">Millionaire Until Morning</Link>
            <Link href="/entertainment/movies/agbara-nla-the-return">Agbara Nla: The Return</Link>
            <Link href="/entertainment/series/afobaje-2026">Afobaje Yoruba series</Link>
          </div>
        </div>
      </section>

      <section className="minimal-home-section minimal-home-services" aria-labelledby="home-services-title">
        <div className="container minimal-split">
          <div className="minimal-section-copy">
            <span className="eyebrow">Services</span>
            <h2 id="home-services-title">Find the process you need.</h2>
            <p>Search in plain language. Open a guide only when you need the details.</p>
            <div className="minimal-inline-links">
              {quickServices.map((item) => <Link href={item.href} key={item.href}>{item.label}</Link>)}
            </div>
          </div>

          <div className="minimal-service-search">
            <ServiceSearch />
          </div>
        </div>
      </section>

      <section className="minimal-home-section minimal-home-tour" aria-labelledby="home-tour-title">
        <div className="container">
          <div className="minimal-section-heading">
            <div>
              <span className="eyebrow">Tour Nigeria</span>
              <h2 id="home-tour-title">Where to go next.</h2>
            </div>
            <Link href="/explore">Explore Nigeria →</Link>
          </div>

          <form className="section-quick-search" action="/explore#places" method="get" role="search">
            <label>
              <span>Search Tour Nigeria</span>
              <input type="search" name="q" placeholder="City, hotel, restaurant or attraction…" />
            </label>
            <button type="submit">Search places</button>
          </form>

          <div className="minimal-travel-grid">
            {travelHighlights.map((guide) => (
              <Link href={"/explore/" + guide.slug} className="minimal-travel-card" key={guide.slug}>
                <span>{guide.region}</span>
                <strong>{guide.shortTitle}</strong>
                <small>{guide.kind === "city" ? "City guide" : "Destination guide"} →</small>
              </Link>
            ))}
          </div>

          <div className="minimal-inline-links" aria-label="Tour Nigeria shortcuts">
            <Link href="/explore/events">Events & festivals</Link>
            <Link href="/explore/things-to-do-lagos">Things to do in Lagos</Link>
            <Link href="/explore/things-to-do-abuja">Things to do in Abuja</Link>
            <Link href="/explore/lagos-abeokuta-ibadan-train-guide">Lagos–Abeokuta–Ibadan rail guide</Link>
            <Link href="/explore/enugu-state-tourism-route">Explore Enugu State</Link>
            <Link href="/explore?q=restaurant#places">Restaurants</Link>
            <Link href="/explore?q=hotel#places">Hotels & stays</Link>
          </div>
        </div>
      </section>

      <section className="minimal-home-section minimal-home-jobs" aria-labelledby="home-jobs-title">
        <div className="container">
          <div className="minimal-section-heading">
            <div>
              <span className="eyebrow">Jobs & Careers</span>
              <h2 id="home-jobs-title">Know what is open before you apply.</h2>
            </div>
            <Link href="/jobs">Browse careers →</Link>
          </div>

          <form className="section-quick-search" action="/jobs#opportunities" method="get" role="search">
            <label>
              <span>Search jobs & careers</span>
              <input type="search" name="q" placeholder="Employer, role, qualification or field…" />
            </label>
            <button type="submit">Search jobs</button>
          </form>

          <div className="minimal-inline-links" aria-label="Popular recruitment and career guides">
            <Link href="/jobs/nigerian-army-92rri-2026">Army 92RRI recruitment status</Link>
            <Link href="/jobs/remote">Remote jobs in Nigeria</Link>
            <Link href="/jobs/graduate">Graduate jobs &amp; trainee programmes</Link>
            <Link href="/jobs/internships">Internships &amp; SIWES</Link>
          </div>

          <div className="home-jobs-grid">
            <Link href="/jobs/government" className="home-job-feature">
              <div className="home-job-feature-summary">
                <span>Government tracker</span>
                <strong>{governmentOpportunities.length} verified recruitment guides</strong>
                <small>{activeGovernmentCount} opportunities are currently open or in an active later stage.</small>
              </div>

              <div className="home-job-feature-live">
                <span>{openGovernmentHighlights.length ? "Open now" : "Open opportunities"}</span>
                {openGovernmentHighlights.map((item) => (
                  <div className="home-job-feature-live-item" key={item.slug}>
                    <b>{item.organization}</b>
                    <small>
                      {item.deadline
                        ? "Closes " + new Date(item.deadline + "T00:00:00Z").toLocaleDateString("en-NG", { day: "numeric", month: "short", timeZone: "UTC" })
                        : item.statusLabel}
                    </small>
                  </div>
                ))}
              </div>

              <b className="home-job-feature-cta">Open government tracker →</b>
            </Link>
            <div className="home-job-list">
              {secondaryGovernmentHighlights.map((item) => (
                <Link href={"/jobs/" + item.slug} key={item.slug}>
                  <span>{item.statusLabel}</span>
                  <strong>{item.organization}</strong>
                  <small>{item.nextMilestone || item.summary}</small>
                </Link>
              ))}
              <Link href="/jobs/private">
                <span>Private institutions</span>
                <strong>{privateOpportunities.length} official employer career routes</strong>
                <small>Graduate programmes, SIWES, internships and professional opportunities.</small>
              </Link>
            </div>
          </div>
        </div>
      </section>


    </>
  );
}
