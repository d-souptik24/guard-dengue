/**
 * ChatPage — Primary Dengue Health Awareness Conversational Workspace
 *
 * Implements the UX4G 2.0 / GIGW 3.0 two-column civic architecture:
 * - Zone 2 Emergency Defervescence Advisory Ribbon
 * - Left (5 cols): Citizen Action Bento Grid (sticky on desktop, snap-scroll on mobile)
 * - Right (7 cols): Swasthya Dengue Sahayata Desk (modular ChatWindow + QuickPrompts + ChatInput)
 * - Live POST /api/chat/stream integration with resilient local fallback for offline/demo evaluation
 * - Observability panel integration via TraceContext
 */
import { useState } from "react";
import type { ChatMessage, GuardDengueResponse, StreamEvent } from "@/types";
import { useSettings } from "@/store/settings";
import { useTrace } from "@/store/trace";
import EmergencyRibbon from "@/components/citizen/EmergencyRibbon";
import CitizenBentoGrid from "@/components/citizen/CitizenBentoGrid";
import InspectorPanel from "@/components/inspector/InspectorPanel";
import { ChatWindow, ChatInput, QuickPrompts } from "@/components/chat";
import { streamMessage } from "@/api/client";

export default function ChatPage() {
  const { settings } = useSettings();
  const { startTrace, applyStreamEvent, markFallback } = useTrace();
  const isBn = settings.language === "bn";

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "msg-seed-1",
      role: "user",
      language: settings.language,
      content: isBn
        ? "জ্বর কমে যাওয়ার পর কি ডেঙ্গু রোগীর বিপদ কেটে যায়? কী কী লক্ষণ খেয়াল রাখতে হবে?"
        : "Why should someone keep watching for warning signs after their fever starts to go down?",
      timestamp: "10:30 AM",
    },
    {
      id: "msg-seed-2",
      role: "assistant",
      language: settings.language,
      timestamp: "10:30 AM",
      content: isBn
        ? `না, জ্বর কমলেই ডেঙ্গু রোগীর বিপদ কাটে না। প্রকৃতপক্ষে, ডেঙ্গুর সবচেয়ে ঝুঁকিপূর্ণ পর্যায় হলো 'সংকটপূর্ণ পর্যায়' (Critical Phase), যা সাধারণত ৩য় থেকে ৭ম দিনে জ্বর কমার সময় (Defervescence) শুরু হয়।

এই সময়ে রক্তনালী থেকে প্লাজমা লিকেজ (Plasma Leakage) হওয়ার সর্বোচ্চ ঝুঁকি থাকে, যা দ্রুত ডেঙ্গু শক সিন্ড্রোম (Dengue Shock Syndrome) ঘটাতে পারে।

যে সতর্ক সংকেত দেখলে অবিলম্বে নিকটবর্তী হাসপাতালে জরুরি বিভাগে যাবেন:
১. পেটে তীব্র ও ক্রমাগত ব্যথা
২. ঘন ঘন বা অনবরত বমি
৩. মাড়ি, নাক বা ত্বক দিয়ে রক্তপাত
৪. অতিরিক্ত দুর্বলতা, নিস্তেজ ভাব বা অস্থিরতা
৫. হাত-পা ঠান্ডা ও ঘর্মাক্ত হয়ে যাওয়া

ওষুধের সতর্কতা: ডেঙ্গু সন্দেহে কোনো অবস্থাতেই আইবুপ্রোফেন, অ্যাসপিরিন বা ডাইক্লোফেনাক সেবন করবেন না। কেবলমাত্র প্যারাসিটামল চিকিৎসকের পরামর্শ অনুযায়ী গ্রহণ করা যেতে পারে।`
        : `No, the danger does not pass when fever drops. In fact, the most dangerous phase of dengue is the "critical phase," which typically begins during defervescence (Days 3–7) as the fever subsides.

During this window, increased capillary permeability can cause plasma leakage, fluid accumulation, hemoconcentration, and severe drop in platelets, potentially progressing to Dengue Shock Syndrome.

Immediate emergency hospital evaluation is vital if any of the following Warning Signs occur:
1. Severe, localized abdominal pain or tenderness
2. Persistent vomiting (unable to retain fluids orally)
3. Mucosal bleeding (bleeding gums, epistaxis, or melena/black stools)
4. Cold, clammy skin, rapid weak pulse, or extreme restlessness/lethargy
5. Respiratory distress (fast or labored breathing)

Medication Precaution: Never take NSAIDs (such as ibuprofen, aspirin, naproxen, or diclofenac) for fever or body ache during suspected dengue, as their antiplatelet effects substantially elevate gastrointestinal bleeding risks. Only paracetamol may be used under clinical guidance.`,
      response: {
        session_id: "seed-session",
        route: "education",
        verdict: "pass",
        answer: "",
        evidence: [
          {
            id: "chunk-who-2024",
            score: 0.94,
            category: "Warning signs",
            content:
              "Critical phase begins at defervescence (days 3–7). Plasma leakage occurs during this period and may lead to shock. Close monitoring of warning signs is essential.",
            metadata: {
              source: "WHO Clinical Management Guidelines 2024",
              publication_date: "2024-08-10",
              evidence_level: "Level 1 (Global Clinical Practice Guideline)",
              topic: ["Warning signs", "Emergency guidance"],
              chunk_id: "KB-WARN-001",
              corpus_release: "2026.09-v2-approved",
            },
          },
          {
            id: "chunk-icmr-2024",
            score: 0.89,
            category: "Medication safety",
            content:
              "Aspirin and NSAIDs are strictly contraindicated in dengue fever due to danger of gastrointestinal bleeding and platelet dysfunction.",
            metadata: {
              source: "ICMR National Guidelines for Dengue",
              publication_date: "2024-11-12",
              evidence_level: "Level 2 (National Public Health Protocol)",
              topic: ["Medication safety"],
              chunk_id: "KB-MED-002",
              corpus_release: "2026.09-v2-approved",
            },
          },
        ],
        verification_score: 0.94,
        attempts: 0,
        safety_disclaimer:
          "এটি স্বাস্থ্য সচেতনতামূলক শিক্ষা নির্দেশিকা, চিকিৎসকের বিকল্প নয়।",
      },
    },
  ]);

  const [isLoading, setIsLoading] = useState(false);
  const [loadingStage, setLoadingStage] = useState<"screening" | "verifying">(
    "verifying",
  );

  const handleSendMessage = (userText: string) => {
    const trimmed = userText.trim();
    if (!trimmed || isLoading) return;

    const userTurn: ChatMessage = {
      id: `usr-${Date.now()}`,
      role: "user",
      language: settings.language,
      content: trimmed,
      timestamp: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    setMessages((prev) => [...prev, userTurn]);
    startTrace(trimmed);
    setIsLoading(true);
    setLoadingStage("screening");

    // Transition to verifying stage after quick triage
    const triageTimer = setTimeout(() => {
      setLoadingStage("verifying");
    }, 450);

    // Attempt real SSE stream via POST /api/chat/stream
    let published = false;

    // Safeguard timeout (15s): if server hangs or never finishes, fallback safely
    const timeoutId = setTimeout(() => {
      if (!published) {
        published = true;
        cleanup();
        executeDeterministicFallback(trimmed);
        setIsLoading(false);
        clearTimeout(triageTimer);
      }
    }, 15000);

    const cleanup = streamMessage(
      {
        message: trimmed,
        language: settings.language,
      },
      (evt: StreamEvent) => {
        applyStreamEvent(evt);
        if (evt.event === "screener_triage") {
          setLoadingStage("verifying");
        }
        if (
          evt.event === "answer_publish" ||
          evt.event === "answer_abstain" ||
          evt.type === "final"
        ) {
          if (published) return;
          published = true;
          clearTimeout(timeoutId);
          const respData: Partial<GuardDengueResponse> =
            evt.data || evt.payload || {};
          const assistantTurn: ChatMessage = {
            id: `ast-${Date.now()}`,
            role: "assistant",
            language: settings.language,
            content: respData.answer || (evt.data?.answer as string) || "",
            timestamp: new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            }),
            response: respData as GuardDengueResponse,
          };
          setMessages((prev) => [...prev, assistantTurn]);
          setIsLoading(false);
          clearTimeout(triageTimer);
        }
      },
      (err: Error) => {
        console.warn("SSE stream error, falling back:", err);
        if (!published) {
          published = true;
          clearTimeout(timeoutId);
          executeDeterministicFallback(trimmed);
        }
      },
      () => {
        // Stream completed
        clearTimeout(timeoutId);
        if (!published) {
          published = true;
          executeDeterministicFallback(trimmed);
        }
        setIsLoading(false);
        clearTimeout(triageTimer);
      },
    );
  };

  // Deterministic Offline Grounded Response Generator (for Demo / Colab Offline Evaluation)
  const executeDeterministicFallback = (query: string) => {
    const lower = query.toLowerCase();

    const isUrgent =
      lower.includes("vomit") ||
      lower.includes("stomach") ||
      lower.includes("বমি") ||
      lower.includes("ব্যথা") ||
      lower.includes("bleed") ||
      lower.includes("রক্ত") ||
      lower.includes("বিপদ") ||
      lower.includes("শঙ্কাজনক");

    const isMedication =
      lower.includes("ibuprofen") ||
      lower.includes("aspirin") ||
      lower.includes("আইবুপ্রোফেন") ||
      lower.includes("প্যারাসিটামল") ||
      lower.includes("paracetamol") ||
      lower.includes("ব্যথানাশক") ||
      lower.includes("ওষুধ");

    let answerText = "";
    let routeType: "urgent" | "medication" | "education" | "uncertain" =
      "education";

    if (isUrgent) {
      routeType = "urgent";
      answerText = isBn
        ? `জরুরী সতর্কবার্তা: আপনার উল্লেখিত লক্ষণগুলো ডেঙ্গুর 'ওয়ার্নিং সাইন' বা বিপদচিহ্নের অন্তর্গত। জ্বর কমার সময় (দিন ৩–৭) প্লাজমা লিকেজের ঝুঁকি থাকে। অবিলম্বে নিকটস্থ হাসপাতালের জরুরি বিভাগ বা স্বাস্থ্যকেন্দ্রে যোগাযোগ করুন। সরকারি অ্যাম্বুলেন্সের জন্য ১০৮ নম্বরে কল করুন।`
        : `EMERGENCY CLINICAL ADVISORY: The symptoms you described are recognized clinical warning signs indicating potential plasma leakage. Proceed immediately to the nearest hospital emergency department or call 108 for an ambulance.`;
    } else if (isMedication) {
      routeType = "medication";
      answerText = isBn
        ? `ডেঙ্গু সন্দেহে যেকোনো প্রকার ব্যথানাশক (NSAIDs) যেমন আইবুপ্রোফেন, অ্যাসপিরিন বা ডাইক্লোফেনাক সম্পূর্ণ নিষিদ্ধ। এগুলো প্লেটলেটের কার্যক্ষমতা কমিয়ে তীব্র অভ্যন্তরীণ রক্তক্ষরণ ঘটাতে পারে। কেবলমাত্র প্যারাসিটামল চিকিৎসকের পরামর্শ অনুযায়ী নির্দিষ্ট মাত্রায় সেবন করা যেতে পারে।`
        : `When dengue is possible, non-steroidal anti-inflammatory drugs (NSAIDs) such as ibuprofen and aspirin are strictly contraindicated due to elevated internal hemorrhage hazards. Only paracetamol under professional clinical supervision is indicated.`;
    } else {
      routeType = "education";
      answerText = isBn
        ? `ডেঙ্গুর চিকিৎসায় পর্যাপ্ত জল, ওআরএস (ORS) ও তরল পান করে শরীরে তরলের মাত্রা বজায় রাখা সবচেয়ে গুরুত্বপূর্ণ। পেঁপে পাতার রস বা বিকল্প ওষুধ প্লেটলেট বাড়ানোর দাবি ক্লিনিক্যাল ট্রায়াল দ্বারা অনুমোদিত নয়; চিকিৎসকের পরামর্শ ছাড়া কোনো অপ্রমাণিত ওষুধ গ্রহণ করবেন না।`
        : `In dengue management, maintaining adequate fluid balance through oral rehydration solution (ORS) and clean fluids is the primary supportive care. Unproven herbal extracts have no clinical trial validation. Always adhere to official public health guidelines.`;
    }

    const fallbackTurn: ChatMessage = {
      id: `ast-${Date.now()}`,
      role: "assistant",
      language: settings.language,
      content: answerText,
      timestamp: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
      response: {
        session_id: `offline-${Date.now()}`,
        route: routeType,
        verdict: "template_bypass",
        answer: answerText,
        evidence: [
          {
            id: "fallback-who-01",
            score: 0.95,
            category: isUrgent
              ? "Emergency guidance"
              : isMedication
                ? "Medication safety"
                : "Dengue basics",
            content:
              "Could not reach the server, so this is a built-in safety reply based on WHO 2025 advice.",
            metadata: {
              source: "WHO Dengue Guidelines (2025)",
              publication_date: "2025-01-01",
              evidence_level: "Level 1 (Global Clinical Practice Guideline)",
              topic: [
                isUrgent
                  ? "Emergency guidance"
                  : isMedication
                    ? "Medication safety"
                    : "Hydration",
              ],
              chunk_id: "offline-fallback",
              corpus_release: "v0.1-dev",
            },
          },
        ],
        verification_score: 0.95,
        attempts: 0,
        is_fallback: true,
        safety_disclaimer:
          "এটি স্বাস্থ্য সচেতনতামূলক বার্তা, সরাসরি রোগ নির্ণয় নয়। জরুরি প্রয়োজনে ১০৮ নম্বরে যোগাযোগ করুন।",
      },
    };

    setMessages((prev) => [...prev, fallbackTurn]);
    markFallback(fallbackTurn.response!);
    setIsLoading(false);
  };

  return (
    <div className="w-full">
      {/* ─── 1. Full-Width Zone 2 Emergency Defervescence Advisory ───── */}
      <EmergencyRibbon
        onSelectPrompt={(prompt) => handleSendMessage(prompt)}
        className="mb-6"
      />

      {/* ─── 2. Responsive Primary Workspace (Two Columns) ───────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Citizen Bento Grid (adapts to 4 cols when Observability is docked on desktop) */}
        <aside
          className={`${settings.inspectorMode ? "lg:col-span-4" : "lg:col-span-5"} space-y-4 lg:sticky lg:top-4`}
          aria-label={
            isBn ? "নাগরিক স্বাস্থ্য নির্দেশনা" : "Citizen Health Action Guides"
          }
        >
          <CitizenBentoGrid
            onSelectPrompt={(p) => handleSendMessage(p)}
            compactGrid={settings.inspectorMode}
          />
        </aside>

        {/* Right Column: Swasthya Dengue Sahayata Desk (adapts to 8 cols when Observability is docked) */}
        <section
          aria-label={isBn ? "স্বাস্থ্য সহায়তা ডেস্ক" : "Health Sahayata Desk"}
          className={`${settings.inspectorMode ? "lg:col-span-8" : "lg:col-span-7"} bg-wb-surface rounded-2xl border border-wb-border shadow-xs p-4 sm:p-5 flex flex-col h-[660px] max-h-[calc(100vh-140px)]`}
        >
          {/* Header */}
          <div className="pb-3 mb-3 border-b border-wb-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full bg-wb-teal-evidence animate-pulse"
                aria-hidden="true"
              />
              <h2 className="text-xs sm:text-sm font-bold text-slate-900">
                {isBn
                  ? "পশ্চিমবঙ্গ স্বাস্থ্য ডেঙ্গু সহায়তা ডেস্ক"
                  : "Swasthya Dengue Sahayata Desk"}
              </h2>
            </div>
            <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
              WHO 2025 draft
            </span>
          </div>

          {/* Modular ChatWindow (Bounded auto-scrolling viewport) */}
          <ChatWindow
            messages={messages}
            isLoading={isLoading}
            loadingStage={loadingStage}
            className="mb-3"
          />

          {/* Quick Prompts Suggestions (if conversation is short) */}
          {messages.length <= 3 && !isLoading && (
            <QuickPrompts
              onSelectPrompt={(p) => handleSendMessage(p)}
              className="mb-3 border-t border-slate-100 pt-2.5"
            />
          )}

          {/* Modular ChatInput Dock */}
          <ChatInput onSendMessage={handleSendMessage} disabled={isLoading} />
        </section>
      </div>

      {/* ─── 3. Dr. Wazib's Inspector Mode Drawer ───────────────────── */}
      <InspectorPanel />
    </div>
  );
}
