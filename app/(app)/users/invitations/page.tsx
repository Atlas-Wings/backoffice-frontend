import type { Metadata } from "next";
import { UsersList } from "../users-list";

export const metadata: Metadata = { title: "Invitations" };

// The pending invites: the same list, status fixed to "Invited".
export default async function InvitationsPage({ searchParams }: PageProps<"/users/invitations">) {
  return <UsersList mode="invitations" params={await searchParams} />;
}
