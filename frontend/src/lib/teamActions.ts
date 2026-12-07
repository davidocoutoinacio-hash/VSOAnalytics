import { backendFetch } from "./api";
import type { ManagerOption, TeamMemberResponse, TeamNoteData } from "./types";

export async function fetchTeamMember(userId: string, year: number, month: number): Promise<TeamMemberResponse> {
  const params = new URLSearchParams({ year: String(year), month: String(month) });
  return backendFetch<TeamMemberResponse>(`/team/member/${userId}?${params.toString()}`);
}

export async function fetchManagers(): Promise<ManagerOption[]> {
  return backendFetch<ManagerOption[]>("/team/managers");
}

export async function reassignManager(userId: string, newManagerId: string): Promise<void> {
  await backendFetch(`/team/member/${userId}/manager`, {
    method: "PATCH",
    body: JSON.stringify({ new_manager_id: newManagerId }),
  });
}

export async function correctResult(
  userId: string,
  indicatorId: number,
  isoDate: string,
  originalResult: number,
  originalGoal: number
): Promise<void> {
  await backendFetch(`/team/member/${userId}/results/${indicatorId}/${isoDate}`, {
    method: "PATCH",
    body: JSON.stringify({ original_result: originalResult, original_goal: originalGoal }),
  });
}

export async function listTeamNotes(userId: string): Promise<TeamNoteData[]> {
  return backendFetch<TeamNoteData[]>(`/team/member/${userId}/notes`);
}

export async function addTeamNote(
  userId: string,
  referenceYear: number,
  referenceMonth: number,
  body: string
): Promise<TeamNoteData> {
  return backendFetch<TeamNoteData>(`/team/member/${userId}/notes`, {
    method: "POST",
    body: JSON.stringify({ reference_year: referenceYear, reference_month: referenceMonth, body }),
  });
}
