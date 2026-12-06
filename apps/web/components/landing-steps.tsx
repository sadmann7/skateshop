import { CheckIcon } from "lucide-react";

function StepFrame({ children }: { children: React.ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className="flex h-28 flex-col justify-center gap-2 rounded-lg border bg-card p-4 text-sm"
    >
      {children}
    </div>
  );
}

const languages = [
  { name: "English", locale: "en", isChecked: true },
  { name: "español", locale: "es", isChecked: true },
  { name: "Deutsch", locale: "de", isChecked: false },
  { name: "العربية", locale: "ar", isChecked: false },
];

const variants = [
  { name: '8.0"', stock: 12 },
  { name: '8.25"', stock: 8 },
];

export function LandingSteps({ rootDomain }: { rootDomain: string }) {
  const steps = [
    {
      title: "Pick its address",
      body: "Name the store and choose its subdomain. Its country sets the currency it sells in.",
      frame: (
        <StepFrame>
          <span className="text-xs font-medium text-muted-foreground">
            Subdomain
          </span>
          <span className="flex h-9 items-center overflow-hidden rounded-md border bg-background px-3 font-mono text-xs">
            <span>kickflip</span>
            <span className="truncate text-muted-foreground">
              .{rootDomain}
            </span>
          </span>
        </StepFrame>
      ),
    },
    {
      title: "Choose its languages",
      body: "Sell in English, Spanish, German or Arabic, and pick the one the store opens in.",
      frame: (
        <StepFrame>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-2">
            {languages.map((language) => (
              <li key={language.locale} className="flex items-center gap-2">
                <span
                  className={
                    language.isChecked
                      ? "flex size-4 items-center justify-center rounded-[4px] bg-primary text-primary-foreground"
                      : "size-4 rounded-[4px] border bg-background"
                  }
                >
                  {language.isChecked ? <CheckIcon className="size-3" /> : null}
                </span>
                <span lang={language.locale} className="text-xs">
                  {language.name}
                </span>
              </li>
            ))}
          </ul>
        </StepFrame>
      ),
    },
    {
      title: "Connect Stripe",
      body: "Set up the store's own Stripe account without leaving the dashboard. Payments go straight to it.",
      frame: (
        <StepFrame>
          <span className="text-xs font-medium text-muted-foreground">
            Stripe account
          </span>
          <span className="flex items-center justify-between gap-3">
            <span className="font-medium">Card payments</span>
            <span className="flex items-center gap-1.5 rounded-full bg-success/12 px-2 py-0.5 text-xs font-medium text-success">
              <span className="size-1.5 rounded-full bg-success" />
              Active
            </span>
          </span>
        </StepFrame>
      ),
    },
    {
      title: "Add products",
      body: "Give each product a name, link and description, with a price and stock for each variant.",
      frame: (
        <StepFrame>
          <span className="flex items-baseline justify-between gap-3">
            <span className="font-bold font-stretch-semi-expanded">
              Classic Deck
            </span>
            <span className="text-muted-foreground tabular-nums">$59.99</span>
          </span>
          <span className="flex flex-wrap gap-1.5">
            {variants.map((variant) => (
              <span
                key={variant.name}
                className="rounded-md border bg-background px-2 py-0.5 text-xs"
              >
                {variant.name}{" "}
                <span className="text-muted-foreground">
                  {variant.stock} in stock
                </span>
              </span>
            ))}
          </span>
        </StepFrame>
      ),
    },
  ];

  return (
    <section aria-labelledby="how-a-store-opens" className="border-t">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-16 sm:px-6 sm:py-24">
        <h2
          id="how-a-store-opens"
          className="text-3xl leading-tight font-extrabold tracking-[-0.03em] font-stretch-expanded sm:text-4xl"
        >
          How a store opens
        </h2>
        <ol
          role="list"
          className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4"
        >
          {steps.map((step, index) => (
            <li key={step.title} className="flex flex-col gap-5">
              {step.frame}
              <div className="flex flex-col gap-2">
                <h3 className="flex items-baseline gap-2.5 font-semibold">
                  <span
                    aria-hidden="true"
                    className="text-muted-foreground tabular-nums"
                  >
                    {index + 1}
                  </span>
                  {step.title}
                </h3>
                <p className="text-sm text-pretty text-muted-foreground">
                  {step.body}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
