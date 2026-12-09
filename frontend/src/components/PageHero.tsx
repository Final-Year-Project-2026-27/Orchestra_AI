export function PageHero({
  title,
  subtitle,
  aside,
  children,
}: {
  title: string;
  subtitle: string;
  aside?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-6 rounded-lg bg-hero p-6 text-hero-ink lg:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex max-w-2xl flex-col gap-1.5">
          <h1 className="text-balance font-display text-display-lg-mobile text-hero-ink lg:text-display-lg">
            {title}
          </h1>
          <p className="text-pretty font-body text-body-lg text-hero-muted">{subtitle}</p>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}
