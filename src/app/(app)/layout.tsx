import { redirect } from "next/navigation";
import { auth, signOut } from "@/server/auth";
import { Nav } from "@/components/Nav";
import { ReminderBanner } from "@/components/ReminderBanner";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  return (
    <div className="min-h-screen md:flex">
      <Nav
        name={session.user.name ?? ""}
        logout={
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/login" });
            }}
          >
            <button className="btn-ghost w-full justify-start">Abmelden</button>
          </form>
        }
      />
      <main className="mx-auto w-full max-w-6xl flex-1 p-4 md:p-8">
        <ReminderBanner />
        {children}
      </main>
    </div>
  );
}
