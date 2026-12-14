import { StudentDashboard } from "./_components/student-dashboard";

export const metadata = {
  title: "My Learning | Radheshyam Das",
  description: "Track your enrolled courses, quiz attempts, learning streak, and certificates.",
};

export default function DashboardPage() {
  return <StudentDashboard />;
}
