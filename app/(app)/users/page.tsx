import type { Metadata } from "next";
import { UsersList } from "./users-list";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage({ searchParams }: PageProps<"/users">) {
  return <UsersList mode="all" params={await searchParams} />;
}
