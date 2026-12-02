import AttendanceClient from "./AttendanceClient";

export const dynamic = "force-dynamic";

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ taskId?: string; iniciar?: string }> }) {
  const { taskId, iniciar } = await searchParams;
  return <AttendanceClient key={typeof taskId === "string" ? taskId : ""} taskId={typeof taskId === "string" ? taskId : ""} startOnLoad={iniciar === "1"} />;
}
