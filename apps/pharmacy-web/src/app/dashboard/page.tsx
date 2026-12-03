import { redirect } from 'next/navigation';

// This desk has one main screen, so the dashboard address opens it directly.
export default function Page() {
  redirect('/dashboard/pharmacy');
}
