"use client";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/ui/badge";
import { usePremium } from "@/hooks/usePremium";
import { useRouter } from "next/navigation";
import { Check, Sparkles, CalendarDays, Crown } from "lucide-react";
import { format, addDays } from "date-fns";

const tiers = [
  {
    key: "free",
    name: "Free",
    price: "$0",
    desc: "Get started with the essentials.",
    features: ["Basic activity tracking", "Join up to 3 Loops", "Weekly AI insights", "Community feed"],
  },
  {
    key: "premium",
    name: "Premium",
    price: "$12",
    desc: "Unlock the full Momentm experience.",
    features: ["Everything in Free", "Unlimited Loops & Challenges", "Daily AI recalibration", "Predictive performance graphs", "Priority badges & rewards", "1 free coaching session / mo"],
  },
  {
    key: "pro",
    name: "Pro",
    price: "$29",
    desc: "For serious athletes & teams.",
    features: ["Everything in Premium", "1-on-1 coach matching", "Custom training plans", "Advanced analytics export", "Team Loops"],
  },
];

export default function SubscriptionPage() {
  const { isPremium, tier, daysRemaining } = usePremium();
  const router = useRouter();

  const currentPlanKey = isPremium ? tier : "free";
  const expiresAt = isPremium ? addDays(new Date(), daysRemaining) : null;

  return (
    <AppShell headerLeft={
      <div>
        <h1 className="text-xl font-semibold tracking-tight leading-none">Subscription</h1>
        <p className="text-xs text-muted-foreground mt-0.5">Manage your plan and billing.</p>
      </div>
    }>
      <div className="space-y-8 max-w-4xl mx-auto">

        {/* Current plan banner */}
        <div className="glass-strong rounded-2xl p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl gradient-bg flex items-center justify-center shadow-[var(--shadow-glow)]">
              <Crown className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider mb-0.5">Current plan</p>
              <p className="font-semibold text-lg leading-none">
                {isPremium ? "Premium" : "Free"}
              </p>
            </div>
          </div>
          {isPremium && expiresAt ? (
            <div className="text-right">
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground justify-end">
                <CalendarDays className="w-4 h-4" />
                <span>Renews {format(expiresAt, "MMMM d, yyyy")}</span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">{daysRemaining} days remaining</p>
            </div>
          ) : (
            <Badge variant="secondary">No active subscription</Badge>
          )}
        </div>

        {/* Plan cards */}
        <div className="grid md:grid-cols-3 gap-6">
          {tiers.map((t) => {
            const isCurrent = t.key === currentPlanKey;
            return (
              <div
                key={t.name}
                className={`group relative rounded-2xl p-6 transition-all duration-300 ease-out ${
                  isCurrent
                    ? "ring-2 ring-primary bg-gradient-to-b from-primary/5 to-primary/10 shadow-[0_8px_32px_rgba(99,102,241,0.18)]"
                    : "glass hover:shadow-xl hover:-translate-y-1 hover:ring-2 hover:ring-primary/30 cursor-pointer"
                }`}
                onClick={() => {
                  if (isCurrent) return;
                  if (t.key === "premium") router.push("/payment?plan=premium");
                  else if (t.key === "pro") router.push("/payment?plan=pro");
                }}
              >
                {isCurrent && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                    <Badge className="gradient-bg text-primary-foreground px-3 py-1 shadow-md">
                      <Sparkles className="w-3 h-3 mr-1" />Your plan
                    </Badge>
                  </div>
                )}

                <div className="mb-4">
                  <h3 className={`font-bold text-xl ${isCurrent ? "text-primary" : "group-hover:text-primary transition-colors"}`}>
                    {t.name}
                  </h3>
                  <p className="text-sm text-muted-foreground mt-1">{t.desc}</p>
                </div>

                <div className="mb-6">
                  <div className="flex items-end gap-1">
                    <span className="text-5xl font-bold tracking-tight">{t.price}</span>
                    <span className="text-muted-foreground mb-2">/mo</span>
                  </div>
                  {isCurrent && expiresAt && (
                    <p className="text-xs text-primary mt-1 font-medium">
                      Active · expires {format(expiresAt, "MMM d, yyyy")}
                    </p>
                  )}
                </div>

                <button
                  disabled={isCurrent || t.key === "free"}
                  className={`w-full py-2.5 rounded-xl text-sm font-semibold mb-6 transition-all duration-200 ${
                    isCurrent
                      ? "bg-primary/10 text-primary cursor-default"
                      : t.key === "free"
                        ? "border-2 border-border text-muted-foreground cursor-default"
                        : "gradient-bg text-primary-foreground shadow-md hover:shadow-lg hover:opacity-90 active:scale-95"
                  }`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isCurrent || t.key === "free") return;
                    if (t.key === "premium") router.push("/payment?plan=premium");
                    else if (t.key === "pro") router.push("/payment?plan=pro");
                  }}
                >
                  {isCurrent ? "Current plan" : t.key === "free" ? "Free plan" : "Upgrade →"}
                </button>

                <ul className="space-y-3">
                  {t.features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5 text-sm">
                      <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${isCurrent ? "bg-primary/15" : "bg-primary/10 group-hover:bg-primary/20"}`}>
                        <Check className="w-3 h-3 text-primary" />
                      </div>
                      <span className="text-muted-foreground">{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        <p className="text-center text-xs text-muted-foreground pb-4">
          Cancel anytime · Billed monthly · Secured by Stripe
        </p>
      </div>
    </AppShell>
  );
}
