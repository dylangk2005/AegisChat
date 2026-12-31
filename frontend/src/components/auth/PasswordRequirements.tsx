import { Check, Circle, X } from "lucide-react";
import { evaluatePasswordPolicy } from "@/utils/passwordPolicy";

interface PasswordRequirementsProps {
  password: string;
  showErrors?: boolean;
  compact?: boolean;
}

export function PasswordRequirements({
  password,
  showErrors = false,
  compact = false,
}: PasswordRequirementsProps) {
  const policy = evaluatePasswordPolicy(password);
  const rules = [
    { key: "minLength", label: "Tối thiểu 8 ký tự", met: policy.minLength },
    { key: "hasUppercase", label: "Ít nhất 1 chữ in hoa", met: policy.hasUppercase },
    { key: "hasNumber", label: "Ít nhất 1 chữ số", met: policy.hasNumber },
    { key: "hasSpecial", label: "Ít nhất 1 ký tự đặc biệt", met: policy.hasSpecial },
  ];

  const neutralColor = compact ? "text-[var(--text-secondary,#64748b)]" : "text-slate-500";

  return (
    <ul
      className={`grid grid-cols-2 gap-x-3 gap-y-1 ${compact ? "mt-1.5 mb-2 text-[11px]" : "mt-2 text-[11.5px]"}`}
      aria-label="Yêu cầu bảo mật mật khẩu"
    >
      {rules.map((rule) => {
        const colorClass = rule.met
          ? "text-emerald-600"
          : showErrors
            ? "text-red-600"
            : neutralColor;

        return (
          <li key={rule.key} className={`inline-flex items-center gap-1.5 leading-snug ${colorClass}`}>
            {rule.met ? (
              <Check className="h-3.5 w-3.5 shrink-0" />
            ) : showErrors ? (
              <X className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Circle className="h-2.5 w-2.5 shrink-0 mx-0.5 opacity-60" />
            )}
            <span>{rule.label}</span>
          </li>
        );
      })}
    </ul>
  );
}
