"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { getCurrentUser, UserSession, RegisteredMover, getRegisteredMovers, getUserDetailedProfile } from "@/lib/auth";
import {
  getConnectedMovers,
  getConversationMessages,
  sendChatMessage,
  syncMessagesFromApi,
  sendChatMessageAsync,
  syncConnectionsFromApi,
  ChatMessage,
  CONNECTIONS_CHANGED_EVENT,
} from "@/lib/connections";

const ROLE_TAG: Record<string, string> = { owner: "Owner", broker: "Broker", relocator: "Flatmate" };
import "./messages.css";

function MessagesContent() {
  const searchParams = useSearchParams();
  const withUserId = searchParams.get("with");

  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [connections, setConnections] = useState<RegisteredMover[]>([]);
  const [activePartner, setActivePartner] = useState<RegisteredMover | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputVal, setInputVal] = useState("");
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sendError, setSendError] = useState("");
  const feedContainerRef = useRef<HTMLDivElement>(null);
  const isUserScrolledUp = useRef(false);

  const scrollToBottom = (smooth = true) => {
    if (feedContainerRef.current) {
      feedContainerRef.current.scrollTo({
        top: feedContainerRef.current.scrollHeight,
        behavior: smooth ? "smooth" : "auto",
      });
    }
  };

  const handleFeedScroll = () => {
    if (!feedContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = feedContainerRef.current;
    // Consider near bottom if within 80px
    const nearBottom = scrollHeight - scrollTop - clientHeight < 80;
    isUserScrolledUp.current = !nearBottom;
  };

  useEffect(() => {
    const user = getCurrentUser();
    setCurrentUser(user);

    // Sync any updated connections from API first
    syncConnectionsFromApi().then(() => {
      if (user) {
        let conns = getConnectedMovers(user.id);
        setConnections(conns);

        let targetPartner: RegisteredMover | null = null;
        const isSelf = withUserId && (
          withUserId === user.id ||
          (user.email && withUserId.toLowerCase() === user.email.toLowerCase()) ||
          (withUserId === "usr-kartik" && user.email?.toLowerCase().includes("kartik")) ||
          (withUserId === "usr-kajal" && user.email?.toLowerCase().includes("kajal"))
        );

        if (withUserId && !isSelf) {
          const allMovers = getRegisteredMovers();
          targetPartner =
            conns.find((m) => m.id === withUserId || m.email?.toLowerCase() === withUserId.toLowerCase()) ||
            allMovers.find((m) => (m.id === withUserId || m.email?.toLowerCase() === withUserId.toLowerCase()) && m.id !== user.id) ||
            null;
        }

        // If withUserId is self or not found in connections, automatically fall back to first connected partner
        if (!targetPartner && conns.length > 0) {
          targetPartner = conns[0];
        }

        // Guarantee active partner is in connections list
        if (targetPartner && !conns.some((c) => c.id === targetPartner!.id)) {
          conns = [targetPartner, ...conns];
          setConnections(conns);
        }

        setActivePartner(targetPartner);

        if (targetPartner) {
          setLoadingMessages(true);
          syncMessagesFromApi(targetPartner.id)
            .then((msgs) => {
              setMessages(msgs);
            })
            .catch(() => {
              setMessages(getConversationMessages(user.id, targetPartner.id));
            })
            .finally(() => setLoadingMessages(false));
        }
      }
    });
  }, [withUserId]);

  // Keep the conversation list fresh: a request accepted on the other side appears without a reload
  useEffect(() => {
    if (!currentUser) return;
    const refreshList = () => setConnections(getConnectedMovers(currentUser.id));
    const id = window.setInterval(() => {
      syncConnectionsFromApi().catch(() => {});
    }, 5000);
    window.addEventListener(CONNECTIONS_CHANGED_EVENT, refreshList);
    return () => {
      window.clearInterval(id);
      window.removeEventListener(CONNECTIONS_CHANGED_EVENT, refreshList);
    };
  }, [currentUser]);

  // Polling messages every 2.0 seconds
  useEffect(() => {
    if (!currentUser || !activePartner) return;

    const interval = setInterval(async () => {
      try {
        const liveMsgs = await syncMessagesFromApi(activePartner.id);
        if (liveMsgs) {
          setMessages((prev) => {
            if (
              prev.length !== liveMsgs.length ||
              prev[prev.length - 1]?.id !== liveMsgs[liveMsgs.length - 1]?.id ||
              prev[0]?.id !== liveMsgs[0]?.id
            ) {
              return liveMsgs;
            }
            return prev;
          });
          setSendError("");
        }
      } catch {
        // Silently preserve current messages on network blips
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [currentUser, activePartner]);

  // When switching conversation partner, reset scroll position to bottom
  useEffect(() => {
    isUserScrolledUp.current = false;
    setTimeout(() => scrollToBottom(false), 50);
  }, [activePartner?.id]);

  // When messages update: only scroll to bottom if the user has NOT scrolled up to read history
  useEffect(() => {
    if (!isUserScrolledUp.current) {
      scrollToBottom(true);
    }
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputVal.trim() || !currentUser || !activePartner) return;
    setSendError("");

    const textToSend = inputVal.trim();
    setInputVal("");

    // Sending a message always brings user to the latest message
    isUserScrolledUp.current = false;

    try {
      const newMsg = await sendChatMessageAsync(
        currentUser.id,
        currentUser.name,
        activePartner.id,
        textToSend
      );
      setMessages((prev) => {
        if (prev.some((m) => m.id === newMsg.id)) return prev;
        return [...prev, newMsg];
      });
      setTimeout(() => scrollToBottom(true), 50);
      // Immediately refresh thread to stay perfectly synced
      syncMessagesFromApi(activePartner.id).then((fresh) => {
        if (fresh && fresh.length > 0) {
          setMessages(fresh);
          setTimeout(() => scrollToBottom(true), 50);
        }
      });
    } catch (err: any) {
      setSendError(err.message || "Failed to send message. Please ensure your connection is accepted.");
    }
  };

  return (
    <div className="chat-container">
      <div className="chat-frame">
        {/* Left: Connected Partners Sidebar */}
        <aside className="chat-sidebar" aria-label="Connected flatmates chat list">
          <div className="chat-sidebar-header">
            <h2 className="chat-sidebar-title">Direct Messages</h2>
          </div>

          <div className="chat-threads-list">
            {connections.length > 0 ? (
              connections.map((c) => {
                const isSelected = activePartner?.id === c.id;
                const moverPhoto = c.photoUrl || getUserDetailedProfile(c.id)?.photoUrl;
                return (
                  <Link
                    key={c.id}
                    href={`/messages?with=${c.id}`}
                    className={`chat-thread-item ${isSelected ? "active" : ""}`}
                  >
                    <div className="chat-thread-avatar" style={{ overflow: "hidden" }}>
                      {moverPhoto ? (
                        <img
                          src={moverPhoto}
                          alt={c.name}
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        />
                      ) : (
                        c.initials
                      )}
                    </div>
                    <div className="chat-thread-info">
                      <span className="chat-thread-name">
                        {c.name}
                        <span
                          style={{
                            marginLeft: "0.4rem",
                            padding: "0.05rem 0.4rem",
                            borderRadius: 3,
                            fontSize: "0.625rem",
                            fontWeight: 600,
                            letterSpacing: "0.03em",
                            textTransform: "uppercase",
                            verticalAlign: "middle",
                            background: c.role === "relocator" ? "var(--surface-subtle, #f4f1ea)" : "var(--accent-soft, #e9f2ee)",
                            color: c.role === "relocator" ? "var(--text-muted, #475569)" : "var(--accent, #2d6b59)",
                          }}
                        >
                          {ROLE_TAG[c.role] || "Flatmate"}
                        </span>
                      </span>
                      <span className="chat-thread-occ">{c.occupation || "Relocator"}</span>
                    </div>
                  </Link>
                );
              })
            ) : (
              <div style={{ padding: "1.5rem 1rem", fontSize: "0.8125rem", color: "var(--text-muted)", lineHeight: 1.5 }}>
                No conversations yet. Chat opens once a connection request is accepted, whether it's with a flatmate, an owner or a broker.
              </div>
            )}
          </div>
        </aside>

        {/* Right: Message Pane */}
        <main className="chat-main-pane">
          {activePartner ? (
            <>
              {/* Top Bar */}
              <div className="chat-top-bar">
                <div className="chat-target-meta">
                  <div className="chat-target-avatar" style={{ overflow: "hidden" }}>
                    {(activePartner.photoUrl || getUserDetailedProfile(activePartner.id)?.photoUrl) ? (
                      <img
                        src={activePartner.photoUrl || getUserDetailedProfile(activePartner.id)?.photoUrl || ""}
                        alt={activePartner.name}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    ) : (
                      activePartner.initials
                    )}
                  </div>
                  <div className="chat-target-text">
                    <div className="chat-target-name">{activePartner.name}</div>
                    <div className="chat-target-status-wrap">
                      <span className="chat-status-dot" aria-hidden="true" />
                      <span className="chat-target-status">Mutual Connection &middot; {activePartner.location}</span>
                    </div>
                  </div>
                </div>

                <Link
                  href={`/people?id=${activePartner.id}`}
                  className="chat-view-profile-btn"
                >
                  View Profile &rarr;
                </Link>
              </div>

              {/* Messages Feed */}
              <div
                className="chat-messages-feed"
                ref={feedContainerRef}
                onScroll={handleFeedScroll}
              >
                {loadingMessages ? (
                  <div className="chat-status-msg">
                    Loading conversation...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="chat-status-msg">
                    <p style={{ margin: "0 0 0.5rem", fontWeight: 600, color: "var(--navy)" }}>
                      Connection active with {activePartner.name}!
                    </p>
                    <p style={{ margin: 0 }}>
                      Say hello, introduce your move plans, or ask about shared flat options in {activePartner.location}.
                    </p>
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMine =
                      m.senderId === currentUser?.id ||
                      (currentUser?.email && (
                        (m.senderId === "usr-kartik" && currentUser.email.toLowerCase().includes("kartik")) ||
                        (m.senderId === "usr-kajal" && currentUser.email.toLowerCase().includes("kajal")) ||
                        (m.senderId === "usr-sakshi" && currentUser.email.toLowerCase().includes("sakshi"))
                      )) ||
                      (currentUser?.name && m.senderName && m.senderName.trim().toLowerCase() === currentUser.name.trim().toLowerCase());

                    if (isMine) {
                      return (
                        <div key={m.id} className="chat-bubble-row mine">
                          <div className="chat-bubble">{m.text}</div>
                          <span className="chat-bubble-time">{m.timestamp}</span>
                        </div>
                      );
                    }

                    const partnerPhoto = activePartner.photoUrl || getUserDetailedProfile(activePartner.id)?.photoUrl;

                    return (
                      <div key={m.id} className="chat-bubble-row theirs">
                        <div className="chat-incoming-avatar" style={{ overflow: "hidden" }}>
                          {partnerPhoto ? (
                            <img
                              src={partnerPhoto}
                              alt={activePartner.name}
                              style={{ width: "100%", height: "100%", objectFit: "cover" }}
                            />
                          ) : (
                            activePartner.initials
                          )}
                        </div>
                        <div className="chat-bubble-body">
                          <span className="chat-bubble-sender">
                            {m.senderName || activePartner.name}
                          </span>
                          <div className="chat-bubble">{m.text}</div>
                          <span className="chat-bubble-time">{m.timestamp}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {sendError && (
                <div className="chat-error-banner">
                  {sendError}
                </div>
              )}

              {/* Chat Input */}
              <form onSubmit={handleSendMessage} className="chat-input-area">
                <input
                  type="text"
                  className="chat-input-field"
                  placeholder={`Message ${activePartner.name}...`}
                  value={inputVal}
                  onChange={(e) => setInputVal(e.target.value)}
                  autoFocus
                />
                <button type="submit" className="chat-send-btn" disabled={!inputVal.trim()}>
                  Send
                </button>
              </form>
            </>
          ) : (
            <div className="chat-empty-state">
              <h3 className="chat-empty-title">Mutual Consent Chat</h3>
              <p className="chat-empty-desc">
                SettleMate keeps conversations private. Both relocators must connect before messaging unlocks.
              </p>
              <div style={{ marginTop: "1rem", display: "flex", gap: "1rem" }}>
                <Link
                  href="/people"
                  className="chat-send-btn"
                  style={{ textDecoration: "none" }}
                >
                  Explore Movers
                </Link>
                <Link
                  href="/connections"
                  className="chat-send-btn"
                  style={{ textDecoration: "none", backgroundColor: "transparent", color: "var(--navy)", border: "1px solid var(--border)" }}
                >
                  View Connections
                </Link>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<div style={{ padding: "2rem" }}>Loading messages...</div>}>
      <MessagesContent />
    </Suspense>
  );
}
