"use client";

import * as React from "react";
import { Check, Eye, EyeOff } from "lucide-react";
import { Input, type InputProps } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { evaluatePasswordStrength } from "@/schemas/auth.schema";

export const PasswordInput = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, ...props }, ref) => {
    const [visible, setVisible] = React.useState(false);

    return (
      <div className="relative">
        <Input
          ref={ref}
          type={visible ? "text" : "password"}
          className={cn("pr-11", className)}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {visible ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>
    );
  }
);
PasswordInput.displayName = "PasswordInput";

interface PasswordStrengthMeterProps {
  password: string;
}

export function PasswordStrengthMeter({ password }: PasswordStrengthMeterProps) {
  const result = evaluatePasswordStrength(password);

  const barColors: Record<number, string> = {
    0: "bg-border",
    1: "bg-destructive",
    2: "bg-warning",
    3: "bg-accent",
    4: "bg-success",
  };

  const criteria = [
    { key: "minLength", label: "10+ characters", met: result.checks.minLength },
    { key: "hasUppercase", label: "Uppercase letter", met: result.checks.hasUppercase },
    { key: "hasLowercase", label: "Lowercase letter", met: result.checks.hasLowercase },
    { key: "hasNumber", label: "Number", met: result.checks.hasNumber },
    { key: "hasSpecial", label: "Special character", met: result.checks.hasSpecial },
  ];

  return (
    <div className="space-y-2 pt-1" aria-live="polite">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">Password strength</span>
        <span className="font-medium text-foreground">
          {password.length > 0 ? result.label : "Enter password"}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-1.5" role="presentation">
        {[1, 2, 3, 4].map((segment) => (
          <div
            key={segment}
            className={cn(
              "h-1.5 rounded-full transition-colors",
              segment <= result.score ? barColors[result.score] : "bg-secondary"
            )}
          />
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1 pt-1 text-xs text-muted-foreground">
        {criteria.map((item) => (
          <li
            key={item.key}
            className={cn("flex items-center gap-1.5", item.met && "text-success font-medium")}
          >
            <Check
              className={cn("h-3 w-3 shrink-0", item.met ? "opacity-100" : "opacity-30")}
              aria-hidden="true"
            />
            <span>{item.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
