import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, isDemo } from "@/lib/api";
import { useOptionalAccount } from "@/lib/account";
import { taskDescription } from "@/lib/task-content";

export type AiPlanTask = {
  title: string;
  priority: "Urgent" | "High" | "Medium" | "Low";
  deliverables: string[];
};
export type WeeklyAiRequest =
  | { job: "organize_plan"; week: string; text: string }
  | { job: "deliverables"; title: string; text: string }
  | {
      job: "rephrase";
      field: "summary" | "blockers" | "nextWeek" | "note" | "progress" | "next";
      text: string;
    }
  | {
      job: "suggest";
      field: "summary" | "blockers" | "nextWeek" | "note";
      week: string;
      phase: "plan" | "report";
      text: string;
    }
  | { job: "suggest_monthly"; field: "progress" | "blockers" | "next"; month: string; text: string }
  | { job: "check"; week: string; phase: "plan" | "report"; submission: unknown }
  | { job: "ceo_summary"; from: string; to: string; department?: string; staff?: string }
  | {
      job: "ceo_ask";
      from: string;
      to: string;
      department?: string;
      staff?: string;
      question: string;
    };
type AiReply = { text?: string; items?: string[]; tasks?: AiPlanTask[]; remaining: number };

export function useWeeklyAi() {
  const account = useOptionalAccount()?.account;
  const client = useQueryClient();
  const key = ["weekly-ai", account?.id];
  const status = useQuery({
    queryKey: key,
    queryFn: () =>
      api<{ configured: boolean; limit: number; remaining: number }>("/weekly/ai/status"),
    enabled: !isDemo && !!account && account.role !== "system_admin",
    staleTime: 60000,
    retry: false,
  });
  const ask = async (body: WeeklyAiRequest) => {
    const reply = await api<AiReply>("/weekly/ai", { method: "POST", body: JSON.stringify(body) });
    client.setQueryData(key, (current: typeof status.data) =>
      current ? { ...current, remaining: reply.remaining } : current,
    );
    return reply;
  };
  return {
    available: !!status.data?.configured,
    remaining: status.data?.remaining ?? 0,
    ask,
  };
}

export function deliverablesHtml(titles: string[]) {
  return taskDescription(
    "",
    titles.map((title) => ({ id: crypto.randomUUID(), title, done: false, status: "pending" })),
  );
}
