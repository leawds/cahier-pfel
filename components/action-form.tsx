"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button, type ButtonProps } from "@/components/ui/button";
import type { FormState } from "@/lib/form-state";

export function ActionForm({
  action,
  children,
  label,
  variant,
  size,
  className,
  disabled,
  icon,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  children?: React.ReactNode;
  label: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
  disabled?: boolean;
  icon?: React.ReactNode;
}) {
  const router = useRouter();
  const [state, dispatch, pending] = useActionState(action, {});
  useEffect(() => {
    if (state.href) router.push(state.href);
  }, [router, state.href]);

  return (
    <form action={dispatch} className={className || "action-form"}>
      {children}
      <Button type="submit" variant={variant} size={size} disabled={disabled || pending || Boolean(state.href)}>
        {icon}
        {pending || state.href ? "Patiente…" : label}
      </Button>
      {state.error && <p role="alert" className="feedback error">{state.error}</p>}
      {state.success && !state.href && <p role="status" className="feedback success">{state.success}</p>}
    </form>
  );
}
