"use client";
import { AppShell } from "@/components/AppShell";
import { ConfirmModal } from "@/components/ConfirmModal";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Sparkles, Send, Trash2, Plus, ChevronRight, Flame, Zap, Apple, Wind,
  PanelLeftOpen, PanelLeftClose, MessageCircle, Dumbbell, Moon, Coffee,
  Heart, Timer, TrendingUp, Brain, Salad, Lock, Crown,
} from "lucide-react";
import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePremium } from "@/hooks/usePremium";
import { apiFetch } from "@/lib/api";

// ─── Subscription chat limits ─────────────────────────────────────────────────
// Controls how many conversations each tier can have.
// Free=5, Premium=30, Pro=unlimited. Used by `atLimit` below.
const CONV_LIMITS: Record<string, number> = { free: 5, premium: 30, pro: Infinity };

// ─── Types ───────────────────────────────────────────────────────────────────
type Message = { role: "user" | "assistant" ; content: string };
type Conversation = { id: string; title: string; messages: Message[]; createdAt: number };
type PlanSummary = {
  has_goal: boolean;
  goal?: { goal_text: string; timeframe_days: number; days_remaining: number };
  current_plan?: { plan_data: { target_sessions: number; summary: string } };
};

// ─── Quick-prompt pool ────────────────────────────────────────────────────────
// 12 prompts shown 4 at a time, cycling every 8 s. See `pickRandom` + the
// interval effect below.
const PROMPT_POOL = [
  { icon: Flame,      label: "I'm feeling sore — should I rest today?" },
  { icon: Apple,      label: "What should I eat before my session?" },
  { icon: Zap,        label: "I missed 2 days — how do I catch up?" },
  { icon: Wind,       label: "How do I improve my recovery?" },
  { icon: Dumbbell,   label: "How do I build strength without a gym?" },
  { icon: Moon,       label: "How can I sleep better for recovery?" },
  { icon: Coffee,     label: "Is caffeine helping or hurting my training?" },
  { icon: Heart,      label: "What's a good heart rate zone for fat loss?" },
  { icon: Timer,      label: "How long should my warm-up be?" },
  { icon: TrendingUp, label: "My progress has stalled — what should I change?" },
  { icon: Brain,      label: "How do I stay motivated on low-energy days?" },
  { icon: Salad,      label: "How much protein do I actually need?" },
];

function pickRandom(pool: typeof PROMPT_POOL, n: number) {
  return [...pool].sort(() => Math.random() - 0.5).slice(0, n);
}

// ─── Page component ───────────────────────────────────────────────────────────
export default function AIPage() {

  // ── State ──────────────────────────────────────────────────────────────────
  const [msg, setMsg] = useState("");                          // current input value
  const [messages, setMessages] = useState<Message[]>([]);    // messages in the active conversation
  const [loading, setLoading] = useState(false);              // true while waiting for AI response
  const [conversations, setConversations] = useState<Conversation[]>([]); // all conversations from API
  const [currentConvId, setCurrentConvId] = useState<string | null>(null); // active conversation ID
  const [plan, setPlan] = useState<PlanSummary | null>(null); // user's training plan (for the banner)
  const [sidebarOpen, setSidebarOpen] = useState(true);       // sidebar expanded/collapsed
  const [viewingHistory, setViewingHistory] = useState(false);// true = show history list in main area
  const [shownPrompts, setShownPrompts] = useState(() => pickRandom(PROMPT_POOL, 4)); // 4 active prompts
  const [promptVisible, setPromptVisible] = useState(true);   // controls fade opacity during cycling
  const [pendingDeleteConvId, setPendingDeleteConvId] = useState<string | null>(null);

  // ── Subscription / limits ──────────────────────────────────────────────────
  const { tier } = usePremium();                              // "free" | "premium" | "pro"
  const convLimit = CONV_LIMITS[tier] ?? CONV_LIMITS.free;   // max conversations for this tier
  const atLimit = conversations.length >= convLimit;          // true when user can't add more

  const messagesEndRef = useRef<HTMLDivElement>(null);        // used to scroll to latest message

  // ── Sidebar helpers ────────────────────────────────────────────────────────
  // Called by: clicking anywhere on collapsed sidebar, toggle button when closed
  const expandSidebar = () => setSidebarOpen(true);
  // Called by: toggle button when sidebar is open (only way to collapse)
  const collapseSidebar = () => setSidebarOpen(false);

  // ── API helpers ────────────────────────────────────────────────────────────
  const API = "http://127.0.0.1:8000/api";

  // Fire-and-forget save — called after sending a message or switching conversations.
  // PUT /api/ai/conversations/<id>/ with the latest title + messages.
  const apiSaveConv = (convId: string, title: string, msgs: Message[]) => {
    apiFetch(`${API}/ai/conversations/${convId}/`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, messages: msgs }),
    }, { redirect: false }).catch(() => {});
  };

  // ── Effects ────────────────────────────────────────────────────────────────

  // Fetch training plan for the banner at the top of the page.
  useEffect(() => {
    apiFetch("http://127.0.0.1:8000/api/plan/", {}, { redirect: false })
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d) setPlan(d); })
      .catch(() => {});
  }, []);

  // On mount: load all conversations from the backend.
  // If none exist yet, create one blank conversation automatically.
  useEffect(() => {
    apiFetch(`${API}/ai/conversations/`, {}, { redirect: false })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          setConversations(data);
          setCurrentConvId(data[0].id);
          setMessages(data[0].messages);
        } else {
          apiFetch(`${API}/ai/conversations/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: "New Chat", messages: [] }),
          }, { redirect: false })
            .then(r => r.ok ? r.json() : null)
            .then(conv => { if (conv) { setConversations([conv]); setCurrentConvId(conv.id); setMessages([]); } })
            .catch(() => {});
        }
      })
      .catch(() => {});
  }, []);

  // Auto-scroll to the bottom whenever messages change.
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Cycle quick-prompts every 8 s: fade out → swap 4 new random picks → fade in.
  useEffect(() => {
    const interval = setInterval(() => {
      setPromptVisible(false);
      setTimeout(() => {
        setShownPrompts(pickRandom(PROMPT_POOL, 4));
        setPromptVisible(true);
      }, 350);
    }, 8000);
    return () => clearInterval(interval);
  }, []);

  // ── Conversation actions ───────────────────────────────────────────────────

  // NEW CHAT BUTTON (sidebar expanded + history view card)
  // Saves current conversation, then POSTs a blank one to the backend.
  // Blocked if `atLimit` — shows Lock/Upgrade UI instead.
  const createNewConversation = async () => {
    if (atLimit) return;
    if (currentConvId) {
      const cur = conversations.find(c => c.id === currentConvId);
      if (cur) apiSaveConv(currentConvId, cur.title, messages);
    }
    try {
      const res = await apiFetch(`${API}/ai/conversations/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "New Chat", messages: [] }),
      }, { redirect: false });
      const conv = await res.json();
      setConversations(prev => [conv, ...prev.map(c => c.id === currentConvId ? { ...c, messages } : c)]);
      setCurrentConvId(conv.id);
      setMessages([]);
      setViewingHistory(false);
    } catch {}
  };

  // CONVERSATION ROW CLICK (sidebar list + history view card)
  // Saves current conversation messages, then loads the selected one.
  const loadConversation = (convId: string) => {
    if (currentConvId) {
      const cur = conversations.find(c => c.id === currentConvId);
      if (cur) apiSaveConv(currentConvId, cur.title, messages);
    }
    setConversations(prev => prev.map(c => c.id === currentConvId ? { ...c, messages } : c));
    const conv = conversations.find(c => c.id === convId);
    if (conv) {
      setCurrentConvId(convId);
      setMessages(conv.messages);
      setViewingHistory(false); // switch main area to chat view
    }
  };

  // TRASH ICON (sidebar list + history view card)
  // DELETEs the conversation from the backend, removes it from local state.
  // If it was the active one, switches to the next or creates a fresh blank.
  const deleteConversation = async (convId: string) => {
    apiFetch(`${API}/ai/conversations/${convId}/`, { method: "DELETE" }, { redirect: false }).catch(() => {});
    const updated = conversations.filter(c => c.id !== convId);
    setConversations(updated);
    if (currentConvId === convId) {
      if (updated.length > 0) {
        setCurrentConvId(updated[0].id);
        setMessages(updated[0].messages);
      } else {
        try {
          const res = await apiFetch(`${API}/ai/conversations/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: "New Chat", messages: [] }),
          }, { redirect: false });
          const conv = await res.json();
          setConversations([conv]);
          setCurrentConvId(conv.id);
          setMessages([]);
        } catch {}
      }
    }
  };

  // SEND BUTTON + ENTER KEY + QUICK PROMPT BUTTONS
  // Appends user message immediately, calls /api/chat for AI response,
  // then auto-generates a title on the first message and saves everything
  // to the backend via apiSaveConv.
  const handleSend = async (text?: string) => {
    const content = (text ?? msg).trim();
    if (!content) return;
    const newUserMsg: Message = { role: "user", content };
    const updatedMsgs = [...messages, newUserMsg];
    setMessages(updatedMsgs);
    setMsg("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: updatedMsgs }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      const aiMsg: Message = { role: "assistant", content: data.text || "Sorry, I couldn't respond." };
      const final = [...updatedMsgs, aiMsg];
      setMessages(final);

      if (currentConvId) {
        let title = conversations.find(c => c.id === currentConvId)?.title ?? "New Chat";
        // Auto-generate a 2-4 word title from the very first message
        if (updatedMsgs.length === 1) {
          const titleRes = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ messages: [{ role: "user", content: `Summarize in 2-4 words: "${content}". Reply with ONLY the title.` }] }),
          });
          if (titleRes.ok) {
            const t = await titleRes.json();
            title = (t.text || content).trim().substring(0, 35);
          }
        }
        setConversations(prev => prev.map(c => c.id === currentConvId ? { ...c, title, messages: final } : c));
        apiSaveConv(currentConvId, title, final); // persist to backend
      }
    } catch {
      setMessages([...updatedMsgs, { role: "assistant", content: "⚠️ Error connecting. Check your API." }]);
    } finally {
      setLoading(false);
    }
  };

  const weeksTotal = plan?.goal ? Math.ceil(plan.goal.timeframe_days / 7) : 0;
  const weeksDone = plan?.goal ? weeksTotal - Math.ceil(plan.goal.days_remaining / 7) : 0;

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <AppShell headerLeft={
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-xl gradient-bg flex items-center justify-center shadow-[var(--shadow-glow)] flex-shrink-0">
          <Sparkles className="w-4 h-4 text-primary-foreground" />
        </div>
        <div>
          <h1 className="text-xl font-semibold tracking-tight leading-none">Momentm AI</h1>
          <p className="text-xs text-muted-foreground mt-0.5">Personalized wellness suggestions tuned to your patterns.</p>
        </div>
      </div>
    }>
      <ConfirmModal
        open={pendingDeleteConvId !== null}
        title="Delete conversation?"
        description="This will permanently delete this chat and all its messages. This cannot be undone."
        confirmLabel="Delete chat"
        onConfirm={() => { if (pendingDeleteConvId) deleteConversation(pendingDeleteConvId); setPendingDeleteConvId(null); }}
        onClose={() => setPendingDeleteConvId(null)}
      />
      {/* Full-height two-column layout */}
      <div className="flex -mx-4 -mt-3 lg:-mx-8 lg:-mt-4" style={{ height: "calc(100vh - 88px)" }}>

        {/* ── LEFT SIDEBAR ─────────────────────────────────────────────────────
            Animates between 220px (expanded) and 52px (collapsed).
            Clicking anywhere on the collapsed sidebar calls expandSidebar().     */}
        <aside
          onClick={() => { if (!sidebarOpen) expandSidebar(); }}
          className="flex flex-col shrink-0 overflow-hidden transition-[width] duration-300 ease-in-out border-r"
          style={{
            width: sidebarOpen ? "220px" : "52px",
            borderColor: "var(--border)",
            cursor: sidebarOpen ? "default" : "pointer",
          }}
        >
          {/* TOGGLE BUTTON — collapses when open, expands when closed.
              stopPropagation so it doesn't also fire the aside's onClick.       */}
          <div className="flex items-center gap-1 px-2 py-3 shrink-0">
            {sidebarOpen && (
              <span className="flex-1 text-sm font-semibold px-1 truncate">Chats</span>
            )}
            <button
              onClick={e => { e.stopPropagation(); sidebarOpen ? collapseSidebar() : expandSidebar(); }}
              title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
              className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-accent transition-colors text-muted-foreground hover:text-foreground shrink-0"
            >
              {sidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
            </button>
          </div>

          {/* NEW CHAT BUTTON (expanded sidebar)
              - Under limit  → creates a new blank conversation (createNewConversation)
              - At limit     → becomes a link to /coaching/subscription
              NEW CHAT ICON (collapsed sidebar, the + icon)
              - Under limit  → same as above but icon-only
              - At limit     → Lock icon, not clickable                          */}
          <div className="px-2 pb-3 shrink-0">
            {sidebarOpen ? (
              atLimit ? (
                <Link href="/coaching/subscription" onClick={e => e.stopPropagation()}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors bg-accent/50 text-muted-foreground hover:bg-accent"
                >
                  <Lock className="w-4 h-4 shrink-0" />
                  Upgrade to add more
                </Link>
              ) : (
                <button
                  onClick={e => { e.stopPropagation(); createNewConversation(); }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors hover:bg-accent text-muted-foreground hover:text-foreground"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  New Chat
                </button>
              )
            ) : (
              <button
                onClick={e => { e.stopPropagation(); if (!atLimit) createNewConversation(); }}
                title={atLimit ? "Upgrade to add more chats" : "New Chat"}
                className={`w-8 h-8 flex items-center justify-center rounded-lg transition-colors ${atLimit ? "text-muted-foreground/40 cursor-not-allowed" : "hover:bg-accent text-muted-foreground hover:text-foreground"}`}
              >
                {atLimit ? <Lock className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              </button>
            )}
          </div>

          {/* RECENTS LIST (expanded sidebar only)
              - "x/5" counter shown for Free/Premium (hidden for Pro)
              - Each row click → loadConversation(conv.id)
              - Trash icon click → deleteConversation(conv.id)                  */}
          {sidebarOpen && (
            <>
              <div className="px-3 pb-1.5 flex items-center justify-between shrink-0">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">Recents</p>
                {convLimit !== Infinity && (
                  <p className={`text-[10px] font-medium tabular-nums ${atLimit ? "text-red-400" : "text-muted-foreground"}`}>
                    {conversations.length}/{convLimit}
                  </p>
                )}
              </div>
              <div className="flex-1 overflow-y-auto px-2 pb-4 flex flex-col gap-0.5">
                {conversations.map(conv => (
                  <div
                    key={conv.id}
                    onClick={e => { e.stopPropagation(); loadConversation(conv.id); }}
                    className={`group flex items-center gap-2 px-2 py-2 rounded-lg cursor-pointer transition-colors text-sm ${
                      currentConvId === conv.id && !viewingHistory
                        ? "bg-accent text-foreground font-medium"
                        : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                    }`}
                  >
                    <span className="flex-1 truncate">{conv.title}</span>
                    {/* TRASH ICON — stops propagation so it doesn't also loadConversation */}
                    <button
                      onClick={e => { e.stopPropagation(); setPendingDeleteConvId(conv.id); }}
                      className="shrink-0 p-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity hover:text-foreground"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* CHAT BUBBLE ICON (collapsed sidebar only)
              Clicking this shows the full history list in the main area
              without expanding the sidebar. stopPropagation prevents the
              aside's onClick (which would expand the sidebar) from firing. */}
          {!sidebarOpen && (
            <div className="flex-1 flex flex-col items-center pt-1">
              <button
                onClick={e => { e.stopPropagation(); setViewingHistory(true); }}
                title="View chat history"
                className={`w-8 h-8 flex items-center justify-center rounded-full transition-colors ${
                  viewingHistory
                    ? "bg-accent text-foreground"
                    : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                }`}
              >
                <MessageCircle className="w-4 h-4" />
              </button>
            </div>
          )}
        </aside>

        {/* ── MAIN CONTENT AREA ─────────────────────────────────────────────── */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden p-4 lg:p-6 gap-4">

          {/* PLAN BANNER
              Fetched from /api/plan/ on mount (see effect above).
              - No goal   → "Set up my plan" button → /plan
              - Has goal  → entire card is clickable → /plan               */}
          {plan !== null && (
            <div className="shrink-0">
              {!plan.has_goal ? (
                <Card className="glass-strong border-0 p-5 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold">Get your personalized training plan</p>
                    <p className="text-sm text-muted-foreground mt-0.5">Tell us your goal and the AI builds a week-by-week plan.</p>
                  </div>
                  <Link href="/plan">
                    <Button className="gradient-bg shrink-0">
                      Set up my plan <ChevronRight className="w-4 h-4 ml-1" />
                    </Button>
                  </Link>
                </Card>
              ) : plan.goal && (
                <Link href="/plan" className="block">
                  <Card className="glass-strong border-0 p-4 flex items-center justify-between gap-4 hover:bg-accent/30 transition-colors cursor-pointer">
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Active Plan · Week {weeksDone + 1} of {weeksTotal}</p>
                      <p className="font-semibold truncate">{plan.goal.goal_text}</p>
                      {plan.current_plan && (
                        <p className="text-sm text-muted-foreground mt-0.5">{plan.current_plan.plan_data.summary}</p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-2xl font-bold tabular-nums">{plan.goal.days_remaining}</p>
                      <p className="text-xs text-muted-foreground">days left</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                  </Card>
                </Link>
              )}
            </div>
          )}

          {/* ── HISTORY VIEW ────────────────────────────────────────────────────
              Shown when viewingHistory=true (chat bubble clicked or sidebar
              was in history mode before being expanded).
              - Each conversation row → loadConversation(conv.id)
              - Trash icon           → deleteConversation(conv.id)
              - New Chat button      → createNewConversation() (or Upgrade if at limit)
              ─────────────────────────────────────────────────────────────────── */}
          {viewingHistory ? (
            <Card className="glass-strong border-0 flex-1 min-h-0 flex flex-col p-5">
              <div className="flex items-center justify-between mb-5 shrink-0">
                <h3 className="font-semibold flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-primary" />
                  Chat History
                </h3>
                {/* NEW CHAT / UPGRADE button in history view header */}
                {atLimit ? (
                  <Link href="/coaching/subscription">
                    <Button size="sm" variant="outline" className="gap-2">
                      <Crown className="w-3.5 h-3.5" /> Upgrade
                    </Button>
                  </Link>
                ) : (
                  <Button size="sm" onClick={createNewConversation} className="gradient-bg gap-2">
                    <Plus className="w-3.5 h-3.5" /> New Chat
                  </Button>
                )}
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-2">
                {conversations.length === 0 ? (
                  <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
                    No conversations yet. Start a new chat!
                  </div>
                ) : conversations.map(conv => {
                  const lastMsg = conv.messages.at(-1);
                  const date = new Date(conv.createdAt);
                  const dateStr = date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
                  return (
                    /* CONVERSATION ROW — click to open that conversation */
                    <div
                      key={conv.id}
                      onClick={() => loadConversation(conv.id)}
                      className="group glass rounded-xl px-4 py-3 cursor-pointer hover:bg-accent/60 transition-colors flex items-center gap-3"
                    >
                      <div className="w-9 h-9 rounded-full gradient-bg flex items-center justify-center shrink-0">
                        <MessageCircle className="w-4 h-4 text-primary-foreground" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{conv.title}</p>
                        {lastMsg && (
                          <p className="text-xs text-muted-foreground truncate mt-0.5">
                            {lastMsg.role === "user" ? "You: " : "AI: "}{lastMsg.content}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs text-muted-foreground">{dateStr}</span>
                        {/* TRASH ICON in history row */}
                        <button
                          onClick={e => { e.stopPropagation(); setPendingDeleteConvId(conv.id); }}
                          className="p-1 rounded opacity-0 group-hover:opacity-100 transition-opacity hover:text-foreground text-muted-foreground"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          ) : (

            /* ── CHAT VIEW ──────────────────────────────────────────────────────
                Default view. Shows messages for the active conversation.
                ─────────────────────────────────────────────────────────────── */
            <Card className="glass-strong border-0 flex-1 min-h-0 flex flex-col p-5">
              <h3 className="font-semibold mb-4 flex items-center gap-2 shrink-0">
                <Sparkles className="w-4 h-4 text-primary" />
                Ask Momentm AI
              </h3>

              {/* MESSAGE LIST — scrollable, grows to fill available height */}
              <div className="flex-1 min-h-0 overflow-y-auto space-y-3 mb-4 pr-1">
                {/* Greeting shown only when the conversation is empty */}
                {messages.length === 0 && (
                  <div className="flex gap-3">
                    <div className="w-8 h-8 rounded-full gradient-bg flex items-center justify-center text-primary-foreground text-xs font-semibold shrink-0">AI</div>
                    <div className="glass rounded-2xl rounded-tl-sm p-3 text-sm max-w-md">
                      Hey! Ask me anything about your training, recovery, or nutrition.
                    </div>
                  </div>
                )}
                {messages.map((m, i) => (
                  <div key={i} className={`flex gap-3 ${m.role === "user" ? "justify-end" : ""}`}>
                    {m.role === "assistant" && (
                      <div className="w-8 h-8 rounded-full gradient-bg flex items-center justify-center text-primary-foreground text-xs font-semibold shrink-0">AI</div>
                    )}
                    <div className={`rounded-2xl p-4 text-sm ${m.role === "user" ? "gradient-bg text-primary-foreground rounded-tr-sm max-w-2xl" : "glass rounded-tl-sm max-w-3xl"}`}>
                      <div className="whitespace-pre-wrap break-words">{m.content}</div>
                    </div>
                    {m.role === "user" && (
                      <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold bg-muted shrink-0">U</div>
                    )}
                  </div>
                ))}
                {/* THINKING indicator — shown while waiting for AI response */}
                {loading && (
                  <div className="flex gap-3">
                    <div className="w-8 h-8 rounded-full gradient-bg flex items-center justify-center text-primary-foreground text-xs font-semibold shrink-0">AI</div>
                    <div className="glass rounded-2xl rounded-tl-sm p-3 text-sm"><span className="animate-pulse">Thinking...</span></div>
                  </div>
                )}
                {/* Invisible anchor — scrolled into view after every new message */}
                <div ref={messagesEndRef} />
              </div>

              {/* QUICK PROMPT BUTTONS — 4 of 12, cycling every 8 s with a fade.
                  Each click calls handleSend(prompt.label) directly.
                  Hidden once the conversation has any messages.               */}
              {messages.length === 0 && (
                <div
                  className="grid grid-cols-2 gap-2 mb-4 shrink-0 transition-opacity duration-300"
                  style={{ opacity: promptVisible ? 1 : 0 }}
                >
                  {shownPrompts.map(p => (
                    <button
                      key={p.label}
                      onClick={() => handleSend(p.label)}
                      className="glass rounded-xl px-3 py-2.5 text-left text-sm text-muted-foreground hover:text-foreground hover:bg-accent transition-colors flex items-center gap-2"
                    >
                      <p.icon className="w-3.5 h-3.5 shrink-0" />
                      {p.label}
                    </button>
                  ))}
                </div>
              )}

              {/* INPUT ROW
                  - Typing updates `msg` state via onChange
                  - Enter key → handleSend() (blocked while loading)
                  - SEND BUTTON → handleSend() (disabled when input empty or loading) */}
              <div className="flex gap-2 shrink-0">
                <input
                  value={msg}
                  onChange={e => setMsg(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && !loading && handleSend()}
                  placeholder="Ask anything about your training..."
                  className="flex-1 glass rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                  disabled={loading}
                />
                <Button onClick={() => handleSend()} disabled={loading || !msg.trim()} className="gradient-bg">
                  <Send className="w-4 h-4" />
                </Button>
              </div>
            </Card>
          )}
        </div>
      </div>
    </AppShell>
  );
}
