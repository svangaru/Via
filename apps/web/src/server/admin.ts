import { prisma } from "@via/db/client";

/** Emails in ADMIN_EMAILS (comma-separated): they open /admin/usage and have no daily caps. */
export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email: string | null | undefined): boolean {
  return Boolean(email) && adminEmails().includes(email!.toLowerCase());
}

export async function isAdminUser(userId: string): Promise<boolean> {
  if (adminEmails().length === 0) return false;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  return isAdminEmail(user?.email);
}
