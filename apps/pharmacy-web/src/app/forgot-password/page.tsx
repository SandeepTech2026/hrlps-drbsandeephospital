import { redirect } from 'next/navigation';

// Self-service password reset is not offered: there is no way yet to deliver a
// reset link to a staff member. Staff ask the hospital owner, who resets
// passwords from Owner / Admin > Staff.
export default function Page() {
  redirect('/login');
}
