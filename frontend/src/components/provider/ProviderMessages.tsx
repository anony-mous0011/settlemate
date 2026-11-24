"use client";

import React, { useCallback, useEffect, useRef, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { getCurrentUser, UserSession } from "@/lib/auth";
import { syncMessagesFromApi, sendChatMessageAsync, ChatMessage } from "@/lib/connections";
import { useProviderInbox, partnerOf } from "@/lib/providerInbox";
import "@/app/(tenant)/messages/messages.css";

type Partner = ReturnType<typeof partnerOf>;

function MessagesInner({ basePath }: { basePath: "/owner" | "/broker" }) {
  const router = useRouter();
  const withUserId = useSearchParams().get("with");
  const [user, setUser] = useState<UserSession | null>(null);
  useEffect(() => setUser(getCurrentUser()), []);

  const { connected, enquiries, loading } = useProviderInbox(user);
  const partners: Partner[] = user ? connected.map((c) => partnerOf(c, user)) : [];
  const active = partners.find((p) => p.id === withUserId) || (!withUserId ? partners[0] : undefined);
  const activeId = active?.id;
  const pendingWithTarget = Boolean(
    withUserId && !active && enquiries.some((c) => c.fromUserId === withUserId)
  );

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const feedRef = useRef<HTMLDivElement>(null);
  const userScrolledUp = useRef(false);

  const scrollToBottom = (smooth = true) =>
    feedRef.current?.scrollTo({ top: feedRef.current.scrollHeight, behavior: smooth ? "smooth" : "auto" });

  const loadMessages = useCallback(async (partnerId: string) => {
    const msgs = await syncMessagesFromApi(partnerId);
    setMessages((prev) =>
      prev.length === msgs.length && prev[prev.length - 1]?.id === msgs[msgs.length - 1]?.id ? prev : msgs
    );
  }, []);

  // Load the open conversation, then poll it every 3s
  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    setLoadingMessages(true);
    setSendError("");
    loadMessages(activeId).finally(() => setLoadingMessages(false));
    const id = window.setInterval(() => loadMessages(activeId).catch(() => {}), 3000);
    return () => window.clearInterval(id);
  }, [activeId, loadMessages]);

  useEffect(() => {
    if (!userScrolledUp.current) scrollToBottom(false);
  }, [messages]);

  const selectPartner = (id: string) => router.replace(`${basePath}/messages?with=${encodeURIComponent(id)}`);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || !user || !active || sending) return;
    setSending(true);
    setSendError("");
    try {
      const msg = await sendChatMessageAsync(user.id, user.name, active.id, text);
      setInput("");
      setMessages((prev) => [...prev, msg]);
      userScrolledUp.current = false;
      window.setTimeout(() => scrollToBottom(true), 50);
    } catch (err: any) {
      setSendError(err?.message || "Failed to send. Please retry.");
    } finally {
      setSending(false);
    }
  };

  if (!user) return null;

  return (
    // Same chat UI as the relocator Messages page (messages.css), sized to the portal viewport
    <div className="chat-container" style={{ height: "calc(100vh - 150px)", minHeight: 520 }}>
      <div className="chat-frame">
        <aside className="chat-sidebar" aria-label="Your conversations">
          <div className="chat-sidebar-header">
            <h2 className="chat-sidebar-title">Direct Messages</h2>
          </div>
          <div className="chat-threads-list">
            {loading ? (
              <div className="chat-status-msg">Loading...</div>
            ) : partners.length === 0 ? (
              <div style={{ padding: "1.5rem 1rem", fontSize: "0.8125rem", color: "var(--text-muted)", lineHeight: 1.5 }}>
                No conversations yet. Accept an enquiry in{" "}
                <Link href={`${basePath}/enquiries`} style={{ color: "var(--navy)", fontWeight: 600 }}>Enquiries</Link>, or send an
                introduction from{" "}
                <Link href={`${basePath}/people`} style={{ color: "var(--navy)", fontWeight: 600 }}>Relocator Demand</Link>. Chat opens
                as soon as a request is accepted.
              </div>
            ) : (
              partners.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => selectPartner(p.id)}
                  className={`chat-thread-item ${p.id === activeId ? "active" : ""}`}
                  style={{ width: "100%", textAlign: "left", border: "none", background: "none", font: "inherit", cursor: "pointer" }}
                >
                  <div className="chat-thread-avatar">{p.initials || "SM"}</div>
                  <div className="chat-thread-info">
                    <span className="chat-thread-name">{p.name}</span>
                    <span className="chat-thread-occ">{p.occupation || "Relocator"}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </aside>

        <main className="chat-main-pane">
          {active ? (
            <>
              <div className="chat-top-bar">
                <div className="chat-target-meta">
                  <div className="chat-target-avatar">{active.initials || "SM"}</div>
                  <div className="chat-target-text">
                    <div className="chat-target-name">{active.name}</div>
                    <div className="chat-target-status-wrap">
                      <span className="chat-status-dot" aria-hidden="true" />
                      <span className="chat-target-status">Connected &middot; Looking in {active.location}</span>
                    </div>
                  </div>
                </div>
                <Link href={`${basePath}/people`} className="chat-view-profile-btn">
                  Relocator Demand &rarr;
                </Link>
              </div>

              <div
                className="chat-messages-feed"
                ref={feedRef}
                onScroll={() => {
                  const el = feedRef.current;
                  if (el) userScrolledUp.current = el.scrollHeight - el.scrollTop - el.clientHeight > 80;
                }}
              >
                {loadingMessages && messages.length === 0 ? (
                  <div className="chat-status-msg">Loading conversation...</div>
                ) : messages.length === 0 ? (
                  <div className="chat-status-msg">
                    <p style={{ margin: "0 0 0.5rem", fontWeight: 600, color: "var(--navy)" }}>
                      You&rsquo;re connected with {active.name}!
                    </p>
                    <p style={{ margin: 0 }}>Say hello, share the property details, or arrange a visit.</p>
                  </div>
                ) : (
                  messages.map((m) =>
                    m.senderId === user.id ? (
                      <div key={m.id} className="chat-bubble-row mine">
                        <div className="chat-bubble">{m.text}</div>
                        <span className="chat-bubble-time">{m.timestamp}</span>
                      </div>
                    ) : (
                      <div key={m.id} className="chat-bubble-row theirs">
                        <div className="chat-incoming-avatar">{active.initials || "SM"}</div>
                        <div className="chat-bubble-body">
                          <span className="chat-bubble-sender">{m.senderName || active.name}</span>
                          <div className="chat-bubble">{m.text}</div>
                          <span className="chat-bubble-time">{m.timestamp}</span>
                        </div>
                      </div>
                    )
                  )
                )}
              </div>

              {sendError && <div className="chat-error-banner" role="alert">{sendError}</div>}

              <form onSubmit={handleSend} className="chat-input-area">
                <input
                  type="text"
                  className="chat-input-field"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={`Message ${active.name}...`}
                  maxLength={4000}
                  aria-label={`Message ${active.name}`}
                  autoFocus
                />
                <button type="submit" className="chat-send-btn" disabled={!input.trim() || sending}>
                  {sending ? "Sending..." : "Send"}
                </button>
              </form>
            </>
          ) : (
            <div className="chat-empty-state">
              <h3 className="chat-empty-title">Mutual Consent Chat</h3>
              <p className="chat-empty-desc">
                {withUserId && !loading
                  ? pendingWithTarget
                    ? "This relocator has sent you a request. Accept it in Enquiries to start chatting."
                    : "You can message this person once your connection request has been accepted."
                  : "Conversations stay private. Chat opens as soon as you or the relocator accepts a connection request."}
              </p>
              <div style={{ marginTop: "1rem", display: "flex", gap: "1rem" }}>
                <Link href={`${basePath}/enquiries`} className="chat-send-btn" style={{ textDecoration: "none" }}>
                  View Enquiries
                </Link>
                <Link
                  href={`${basePath}/people`}
                  className="chat-send-btn"
                  style={{ textDecoration: "none", backgroundColor: "transparent", color: "var(--navy)", border: "1px solid var(--border)" }}
                >
                  Relocator Demand
                </Link>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default function ProviderMessages({ basePath }: { basePath: "/owner" | "/broker" }) {
  return (
    <Suspense fallback={<div className="owner-container" style={{ padding: "2rem" }}>Loading messages...</div>}>
      <MessagesInner basePath={basePath} />
    </Suspense>
  );
}
