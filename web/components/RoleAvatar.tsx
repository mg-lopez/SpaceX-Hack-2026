"use client";

import { ROLE_META, type Role } from "@/lib/briefings";
import { PRODUCT_NAME } from "@/lib/brand";

export function RoleAvatar({
  role,
  size = 72,
  active = false,
  speaking = false,
  label,
  subtitle,
}: {
  role: Role | "klara";
  size?: number;
  active?: boolean;
  speaking?: boolean;
  label?: string;
  subtitle?: string;
}) {
  const lit = active || speaking;

  if (role === "klara") {
    return (
      <div className="role-avatar-wrap" data-speaking={speaking}>
        <div
          className="role-avatar role-avatar--klara"
          data-active={lit}
          style={{ width: size, height: size }}
          aria-label={label || PRODUCT_NAME}
        >
          <span>K</span>
        </div>
        {(label || subtitle) && (
          <div className="role-avatar-meta">
            {label && <p>{label}</p>}
            {subtitle && <em>{subtitle}</em>}
          </div>
        )}
      </div>
    );
  }

  const meta = ROLE_META[role];
  return (
    <div className="role-avatar-wrap" data-speaking={speaking}>
      <div
        className="role-avatar"
        data-active={lit}
        style={{
          width: size,
          height: size,
          background: `linear-gradient(145deg, ${meta.accent}, #1a1714)`,
        }}
        aria-label={label || meta.title}
      >
        <span>{meta.initials}</span>
      </div>
      <div className="role-avatar-meta">
        <p>{label || meta.title}</p>
        <em>{subtitle || meta.subtitle}</em>
      </div>
    </div>
  );
}
