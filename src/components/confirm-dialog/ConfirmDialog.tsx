"use client";

import { useCallback, useRef, useState } from "react";
import type { ReactNode } from "react";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import HelpOutlineIcon from "@mui/icons-material/HelpOutlineOutlined";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import { AppDialog } from "@/components/app-dialog/AppDialog";
import { HiddenUsername } from "@/components/hidden-username/HiddenUsername";
import { useI18n } from "@/i18n/provider";

export type ConfirmTone = "default" | "warning" | "danger";

export interface ConfirmOptions {
  title: ReactNode;
  /** Body of the dialog: a sentence, a list, or any other content. */
  content: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Colors the icon and the confirm button. "danger" is for destructive actions. */
  tone?: ConfirmTone;
  /** Optional third choice, shown left of cancel (e.g. "restore the last saved version"). */
  alternativeLabel?: string;
}

/** A dialog asking for one line of text (or a password). Confirming is only possible with non-blank text. */
export interface PromptOptions extends Omit<ConfirmOptions, "alternativeLabel"> {
  label: string;
  initialValue?: string;
  maxLength?: number;
  /** Shown below the field while it is blank. */
  emptyHint?: string;
  /** A password: hidden while typed and passed on as typed, not trimmed. */
  secret?: boolean;
  /** With `secret`: the account it belongs to, for browsers and password managers (see HiddenUsername). */
  username?: string;
}

/** What the user chose. Escape and the backdrop count as "cancel". */
export type ConfirmChoice = "confirm" | "alternative" | "cancel";

export interface ConfirmDialogProps extends ConfirmOptions {
  open: boolean;
  /** Adds a text field; onConfirm then receives its trimmed value. */
  input?: Pick<PromptOptions, "label" | "initialValue" | "maxLength" | "emptyHint" | "secret" | "username">;
  onConfirm: (value?: string) => void;
  onCancel: () => void;
  /** Required when `alternativeLabel` is set. */
  onAlternative?: () => void;
}

const TONE = {
  default: { color: "primary", Icon: HelpOutlineIcon },
  warning: { color: "warning", Icon: WarningAmberIcon },
  danger: { color: "error", Icon: ErrorOutlineIcon },
} as const;

/**
 * The app's one confirmation dialog. Escape and the backdrop count as cancel; cancel has the initial focus,
 * so an accidental Enter never confirms a destructive action.
 */
export function ConfirmDialog({
  open,
  title,
  content,
  confirmLabel,
  cancelLabel,
  alternativeLabel,
  tone = "default",
  input,
  onConfirm,
  onCancel,
  onAlternative,
}: ConfirmDialogProps) {
  const { t } = useI18n();
  const { color, Icon } = TONE[tone];
  const [value, setValue] = useState(input?.initialValue ?? "");
  const blank = Boolean(input) && !value.trim();
  const submit = () => {
    if (blank) return;
    onConfirm(input ? (input.secret ? value : value.trim()) : undefined);
  };
  return (
    <AppDialog
      open={open}
      onClose={onCancel}
      title={title}
      icon={<Icon color={color} aria-hidden />}
      describedByContent
      // With a text field it is a form: Enter submits it, and browsers expect a password field inside one.
      onSubmit={
        input
          ? (event) => {
              event.preventDefault();
              submit();
            }
          : undefined
      }
      actions={
        <>
          {alternativeLabel && onAlternative ? (
            <Button onClick={onAlternative} sx={{ mr: "auto" }}>
              {alternativeLabel}
            </Button>
          ) : null}
          {/* Cancel has the initial focus, unless there is text to type. */}
          <Button onClick={onCancel} autoFocus={!input}>
            {cancelLabel ?? t("confirm.cancel")}
          </Button>
          <Button {...(input ? { type: "submit" as const } : { onClick: submit })} disabled={blank} variant="contained" color={color}>
            {confirmLabel ?? t("confirm.ok")}
          </Button>
        </>
      }
    >
      {content}
      {input?.secret && input.username !== undefined ? <HiddenUsername email={input.username} /> : null}
      {input ? (
        <TextField
          autoFocus
          fullWidth
          size="small"
          margin="dense"
          label={input.label}
          type={input.secret ? "password" : "text"}
          autoComplete={input.secret ? "current-password" : undefined}
          value={value}
          error={blank}
          helperText={blank ? input.emptyHint : undefined}
          slotProps={{ htmlInput: { maxLength: input.maxLength } }}
          onChange={(event) => setValue(event.target.value)}
        />
      ) : null}
    </AppDialog>
  );
}

type Request = { id: number; options: ConfirmOptions; input?: ConfirmDialogProps["input"] };
type Answer = { choice: ConfirmChoice; value?: string };

/**
 * Promise-based use of ConfirmDialog. `confirm` answers yes/no; `choose` also reports the alternative action;
 * `prompt` asks for text and resolves null on cancel. Render `dialog` once in the component.
 * A second request while one is open cancels the first.
 */
export function useConfirmDialog(): {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  choose: (options: ConfirmOptions) => Promise<ConfirmChoice>;
  prompt: (options: PromptOptions) => Promise<string | null>;
  dialog: ReactNode;
} {
  const [request, setRequest] = useState<Request | null>(null);
  const resolver = useRef<((answer: Answer) => void) | null>(null);
  const nextId = useRef(0);

  const settle = useCallback((answer: Answer) => {
    resolver.current?.(answer);
    resolver.current = null;
    setRequest(null);
  }, []);

  const ask = useCallback((next: Omit<Request, "id">) => {
    resolver.current?.({ choice: "cancel" });
    nextId.current += 1;
    setRequest({ ...next, id: nextId.current });
    return new Promise<Answer>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const choose = useCallback((options: ConfirmOptions) => ask({ options }).then((answer) => answer.choice), [ask]);
  const confirm = useCallback((options: ConfirmOptions) => choose(options).then((choice) => choice === "confirm"), [choose]);
  const prompt = useCallback(
    ({ label, initialValue, maxLength, emptyHint, secret, username, ...options }: PromptOptions) =>
      ask({ options, input: { label, initialValue, maxLength, emptyHint, secret, username } }).then((answer) =>
        answer.choice === "confirm" ? (answer.value ?? null) : null,
      ),
    [ask],
  );

  const dialog = request ? (
    <ConfirmDialog
      // A new request starts with a fresh text field.
      key={request.id}
      open
      {...request.options}
      input={request.input}
      onConfirm={(value) => settle({ choice: "confirm", value })}
      onCancel={() => settle({ choice: "cancel" })}
      onAlternative={() => settle({ choice: "alternative" })}
    />
  ) : null;
  return { confirm, choose, prompt, dialog };
}
