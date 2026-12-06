"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
  SidebarTrigger,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarGroup,
} from "@/components/ui/sidebar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { LogOut, BookOpen, ChevronDown, ArrowLeft } from "lucide-react";
import {
  OverviewIso,
  CredentialsIso,
  LaunchIso,
  AnalyticsIso,
  RevenueIso,
} from "@/components/sidebar-iso-icons";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { authClient } from "@/lib/auth-client";
import { LogoutDialog } from "@/modules/space/components/logout-dialog";
import { usePathname } from "next/navigation";

type IconC = React.ComponentType<{ className?: string }>;

/** Shared classes for the isometric nav icons (expanded + collapsed rail). */
const ISO_ICON =
  "size-6! text-neutral-700 dark:text-neutral-300 group-data-[collapsible=icon]:text-black dark:group-data-[collapsible=icon]:text-white";

const NAV_TOP: { href: string; label: string; icon: IconC; exact?: boolean }[] = [
  { href: "/space/creator", label: "Overview", icon: OverviewIso, exact: true },
  { href: "/space/creator/credentials", label: "Credentials", icon: CredentialsIso },
];

const LAUNCH_LINKS: { href?: string; label: string }[] = [
  { href: "/space/creator/my-agents", label: "My agents" },
  { href: "/space/creator/skills", label: "Skills" },
];

const NAV_BOTTOM: { href: string; label: string; icon: IconC }[] = [
  { href: "/space/creator/analytics", label: "Analytics", icon: AnalyticsIso },
  { href: "/space/creator/revenue", label: "Revenue", icon: RevenueIso },
];

const ITEM_ACTIVE =
  "bg-white dark:bg-neutral-800 text-foreground font-medium shadow-xs py-2 px-3 rounded-lg";
const ITEM_IDLE = "text-foreground hover:text-foreground py-2 px-3 rounded-lg";
const LABEL =
  "truncate text-black dark:text-white font-medium text-sm! group-data-[collapsible=icon]:hidden";

export function CreatorSidebar({
  ...props
}: React.ComponentProps<typeof Sidebar>) {
  const pathname = usePathname();
  const { data: session } = authClient.useSession();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [launchOpen, setLaunchOpen] = useState(true);

  useEffect(() => {
    setMounted(true);
  }, []);

  const user = mounted ? session?.user : undefined;
  const name = user?.name || user?.email?.split("@")[0] || "User";
  const email = user?.email || "";
  const avatarImage = user?.image || undefined;
  const initials = name
    .split(" ")
    .map((n: string) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const renderItem = ({
    href,
    label,
    icon: Icon,
    exact,
  }: {
    href: string;
    label: string;
    icon: IconC;
    exact?: boolean;
  }) => {
    const active = exact ? pathname === href : pathname.startsWith(href);
    return (
      <SidebarMenuItem key={href} className="mt-3 first:mt-0">
        <SidebarMenuButton
          render={<Link href={href} />}
          isActive={active}
          tooltip={label}
          className={active ? ITEM_ACTIVE : ITEM_IDLE}
        >
          <Icon className={ISO_ICON} />
          <span className={LABEL}>{label}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };

  return (
    <>
      <Sidebar
        collapsible="icon"
        className="border-none bg-neutral-100 dark:bg-neutral-900 text-sidebar-foreground"
        {...props}
      >
        <SidebarHeader className="p-3 pb-2 flex flex-row items-center justify-between shrink-0">
          <div className="flex items-center gap-2 overflow-hidden">
            <Image
              src="/logo.svg"
              alt="Logo"
              width={72}
              height={22}
              priority
              className="dark:invert brightness-100 object-contain h-9 w-auto shrink-0 group-data-[collapsible=icon]:hidden"
            />
          </div>
          <SidebarTrigger className="text-foreground hover:bg-black/5 dark:hover:bg-white/10 shrink-0" />
        </SidebarHeader>

        <SidebarContent className="p-2 mt-4">
          {/* Documentation Full-Width Button */}
          <div className="mb-3 px-1">
            <Link
              href="/docs"
              title="Documentation"
              className="w-full flex items-center justify-center gap-2 py-2 px-3 bg-white dark:bg-neutral-800 text-foreground font-medium text-xs rounded-md border border-neutral-200 dark:border-neutral-700/80 shadow-sm hover:bg-neutral-50 dark:hover:bg-neutral-700/70 transition-all cursor-pointer group-data-[collapsible=icon]:px-0"
            >
              <BookOpen className="size-3.5 shrink-0" />
              <span className="truncate group-data-[collapsible=icon]:hidden">
                Documentation
              </span>
            </Link>
          </div>

          <SidebarGroup className="p-0">
            <SidebarMenu>
              {NAV_TOP.map((item) => renderItem(item))}

              <SidebarMenuItem className="mt-3">
                <SidebarMenuButton
                  tooltip="Launch-Space"
                  aria-expanded={launchOpen}
                  onClick={() => setLaunchOpen((v) => !v)}
                  className={cn(ITEM_IDLE, "cursor-pointer")}
                >
                  <LaunchIso className={ISO_ICON} />
                  <span className={LABEL}>Launch-Space</span>
                  <ChevronDown
                    className={cn(
                      "ml-auto size-4 text-neutral-600 transition-transform group-data-[collapsible=icon]:hidden",
                      launchOpen && "rotate-180",
                    )}
                  />
                </SidebarMenuButton>
                {launchOpen && (
                  <ul className="mt-0.5 ml-5 flex flex-col gap-0.5 border-l border-dashed border-neutral-600 pl-2 group-data-[collapsible=icon]:hidden dark:border-neutral-700">
                    {LAUNCH_LINKS.map(({ href, label }) => {
                      const active = !!href && pathname.startsWith(href);
                      const cls = cn(
                        "flex h-8 w-full items-center rounded-lg px-2.5 text-[13px] font-medium text-black hover:bg-black/5 dark:text-white dark:hover:bg-white/10",
                        active && "bg-white shadow-xs dark:bg-neutral-800",
                      );
                      return (
                        <li key={label}>
                          {href ? (
                            <Link
                              href={href}
                              aria-current={active ? "page" : undefined}
                              className={cls}
                            >
                              <span className="truncate">{label}</span>
                            </Link>
                          ) : (
                            <button type="button" className={cn(cls, "cursor-default")}>
                              <span className="truncate">{label}</span>
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </SidebarMenuItem>

              {NAV_BOTTOM.map((item) => renderItem(item))}
            </SidebarMenu>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter className="p-2 pb-3 flex flex-col gap-2">
          <Link
            href="/space"
            title="Back to Marketplace"
            className={cn(
              buttonVariants({ variant: "ghost" }),
              "h-9 w-full justify-start gap-2 rounded-lg px-3 text-[13px] font-medium text-black hover:bg-black/5 dark:text-white dark:hover:bg-white/10 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0",
            )}
          >
            <ArrowLeft className="size-4 shrink-0" />
            <span className="truncate group-data-[collapsible=icon]:hidden">
              Back to Marketplace
            </span>
          </Link>

          {/* User Profile Card */}
          <div className="flex items-center justify-between gap-2 p-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-200/80 dark:border-neutral-800 shadow-2xs group-data-[collapsible=icon]:p-1 group-data-[collapsible=icon]:justify-center transition-all">
            <div className="flex items-center gap-2.5 min-w-0 overflow-hidden">
              <Avatar size="sm" className="size-8 shrink-0">
                {avatarImage && <AvatarImage src={avatarImage} alt={name} />}
                <AvatarFallback className="bg-neutral-200 dark:bg-neutral-800 text-foreground text-xs font-semibold">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="flex flex-col min-w-0 leading-tight group-data-[collapsible=icon]:hidden">
                <span className="text-xs font-medium text-foreground truncate">
                  {name}
                </span>
                <span className="text-[11px] text-muted-foreground truncate">
                  {email}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setLogoutOpen(true)}
              title="Log out"
              aria-label="Log out"
              className="size-7 rounded-md flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors shrink-0 group-data-[collapsible=icon]:hidden cursor-pointer"
            >
              <LogOut className="size-3.5" />
            </button>
          </div>
        </SidebarFooter>

        <SidebarRail />
      </Sidebar>

      <LogoutDialog open={logoutOpen} onOpenChange={setLogoutOpen} />
    </>
  );
}
