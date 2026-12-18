"use client";

import { ROLE_META, type Role } from "@/lib/briefings";

export function RoleAvatar({
  role,
  size = 72,
  active = false,
  label,
}: {
  role: Role | "klara";
  size?: number;
  active?: boolean;
  label?: string;
}) {
  if (role === "klara") {
    return (
      <div
        className="role-avatar role-avatar--klara"
        data-active={active}
        style={{ width: size, height: size }}
        aria-label={label || "Klara"}
      >
        <span>K</span>
      </div>
    );
  }

  const meta = ROLE_META[role];
  return (
    <div
      className="role-avatar"
      data-active={active}
      style={{
        width: size,
        height: size,
        background: `linear-gradient(145deg, ${meta.accent}, #1a1714)`,
      }}
      aria-label={label || meta.title}
    >
      <span>{meta.initials}</span>
    </div>
  );
}
