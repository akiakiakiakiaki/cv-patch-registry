"use client";

import { Fragment, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { PersonAvatar } from "@/components/person-avatar/PersonAvatar";
import { ACTIVITY_CATEGORIES, type ActivityAction, type ActivityCategory } from "@/lib/activity/activity-actions";
import type { ActivityItem } from "@/lib/activity/activity-log";
import type { ChangeValue } from "@/lib/activity/activity-changes";
import { api } from "@/lib/api/client";
import { formatTimestamp } from "@/lib/utils/date-format";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/messages";

/** Matches ACTIVITY_PAGE_SIZE: a full page means there may be older entries. */
const PAGE_SIZE = 50;
const CATEGORY_COLOR = { content: "default", admin: "primary", security: "warning" } as const;
const ELEMENT_KINDS = ["knob", "switch", "led", "cable", "port"] as const;
const CHANGE_WORDS = ["added", "removed", "changed"] as const;

type Translate = ReturnType<typeof useI18n>["t"];

const actionLabel = (t: Translate, action: string) => t(`admin.activity.action.${action}` as MessageKey);

/** One detail of an entry as a line: an element with its last state, or a field with its value. */
function describeDetail(t: Translate, key: string, value: ChangeValue): string {
  const [kind, ...rest] = key.split(":");
  const element = ELEMENT_KINDS.find((candidate) => candidate === kind);
  const label = element ? `${t(`admin.activity.element.${element}`)} ${rest.join(":")}` : key.includes(".") ? actionLabel(t, key) : key;
  const word = CHANGE_WORDS.find((candidate) => candidate === value);
  const shown = word
    ? t(`admin.activity.change.${word}`)
    : typeof value === "boolean"
      ? t(value ? "admin.activity.on" : "admin.activity.off")
      : Array.isArray(value)
        ? value.join(", ")
        : String(value ?? "–");
  return `${label}: ${shown}`;
}

/**
 * The owner's activity log: entries newest first with account, action, what it concerns and its details, filtered by
 * category and account, with older entries loaded on demand.
 */
export function ActivityLogView({ initialItems, accounts }: { initialItems: readonly ActivityItem[]; accounts: ReadonlyArray<{ id: string; name: string }> }) {
  const { locale, t } = useI18n();
  const [items, setItems] = useState<readonly ActivityItem[]>(initialItems);
  const [category, setCategory] = useState<ActivityCategory | "">("");
  const [actor, setActor] = useState("");
  const [hasMore, setHasMore] = useState(initialItems.length >= PAGE_SIZE);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());

  async function load(filter: { category: ActivityCategory | ""; actor: string }, last?: ActivityItem) {
    setLoading(true);
    setFailed(false);
    const answer = await api.admin.activity({ category: filter.category, actor: filter.actor, before: last?.lastAt, beforeId: last?.id });
    setLoading(false);
    if (!answer.ok) return setFailed(true);
    setItems((current) => (last ? [...current, ...answer.data.items] : answer.data.items));
    setHasMore(answer.data.items.length >= PAGE_SIZE);
  }

  const toggle = (id: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const timeOf = (item: ActivityItem) => {
    const start = formatTimestamp(item.startedAt, locale);
    if (item.lastAt === item.startedAt) return start;
    // On the same day only the end time follows the start.
    const sameDay = new Date(item.startedAt).toDateString() === new Date(item.lastAt).toDateString();
    const end = sameDay
      ? new Intl.DateTimeFormat(locale === "de" ? "de-DE" : "en-US", { timeStyle: "short" }).format(new Date(item.lastAt))
      : formatTimestamp(item.lastAt, locale);
    return `${start} – ${end}`;
  };

  return (
    <Stack spacing={2}>
      <div>
        <Typography variant="h5" component="h2">
          {t("admin.activity.title")}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {t("admin.activity.intro")}
        </Typography>
      </div>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
        <TextField
          select
          size="small"
          label={t("admin.activity.filterCategory")}
          value={category}
          sx={{ minWidth: 180 }}
          onChange={(event) => {
            const next = event.target.value as ActivityCategory | "";
            setCategory(next);
            void load({ category: next, actor });
          }}
        >
          <MenuItem value="">{t("admin.activity.all")}</MenuItem>
          {ACTIVITY_CATEGORIES.map((value) => (
            <MenuItem key={value} value={value}>
              {t(`admin.activity.category.${value}`)}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label={t("admin.activity.filterAccount")}
          value={actor}
          sx={{ minWidth: 220 }}
          onChange={(event) => {
            setActor(event.target.value);
            void load({ category, actor: event.target.value });
          }}
        >
          <MenuItem value="">{t("admin.activity.all")}</MenuItem>
          {accounts.map((account) => (
            <MenuItem key={account.id} value={account.id}>
              {account.name}
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      {failed ? <Alert severity="error">{t("admin.activity.loadFailed")}</Alert> : null}
      {items.length === 0 ? (
        <Typography color="text.secondary">{t("admin.activity.empty")}</Typography>
      ) : (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t("admin.activity.time")}</TableCell>
                <TableCell>{t("admin.activity.account")}</TableCell>
                <TableCell>{t("admin.activity.action")}</TableCell>
                <TableCell>{t("admin.activity.target")}</TableCell>
                <TableCell>{t("admin.activity.details")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {items.map((item) => {
                const details = Object.entries(item.details).filter(([key]) => key !== "_more");
                const more = Number(item.details._more ?? 0);
                const expanded = open.has(item.id);
                return (
                  <Fragment key={item.id}>
                    <TableRow data-activity={item.action}>
                      <TableCell sx={{ whiteSpace: "nowrap" }}>{timeOf(item)}</TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                          <PersonAvatar image={item.actor?.image} size={24} />
                          <Typography variant="body2" sx={{ fontStyle: !item.actor || item.actor.deleted ? "italic" : undefined }}>
                            {item.actor ? (item.actor.deleted ? t("admin.deletedUser") : item.actor.name) : t("admin.activity.unknownAccount")}
                          </Typography>
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
                          <span>{actionLabel(t, item.action as ActivityAction)}</span>
                          <Chip size="small" color={CATEGORY_COLOR[item.category]} variant="outlined" label={t(`admin.activity.category.${item.category}`)} />
                        </Stack>
                      </TableCell>
                      <TableCell>
                        {item.target ? item.target.name ?? <Box component="span" sx={{ fontStyle: "italic" }}>{t("admin.activity.deletedTarget")}</Box> : "–"}
                      </TableCell>
                      <TableCell>
                        {item.count > 1 ? <Typography variant="body2">{t("admin.activity.changes", { count: item.count })}</Typography> : null}
                        {details.length > 0 ? (
                          <Button size="small" aria-expanded={expanded} onClick={() => toggle(item.id)} sx={{ px: 0, minWidth: 0 }}>
                            {t(expanded ? "admin.activity.hideDetails" : "admin.activity.showDetails")}
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                    {expanded ? (
                      <TableRow>
                        <TableCell colSpan={5} sx={{ bgcolor: "action.hover" }}>
                          <Box component="ul" sx={{ m: 0, pl: 3 }}>
                            {details.map(([key, value]) => (
                              <Typography component="li" variant="body2" key={key}>
                                {describeDetail(t, key, value)}
                              </Typography>
                            ))}
                            {more > 0 ? (
                              <Typography component="li" variant="body2" color="text.secondary">
                                {t("admin.activity.more", { count: more })}
                              </Typography>
                            ) : null}
                          </Box>
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {hasMore ? (
        <Button variant="outlined" disabled={loading} sx={{ alignSelf: "flex-start" }} onClick={() => void load({ category, actor }, items.at(-1))}>
          {t("admin.activity.loadMore")}
        </Button>
      ) : null}
    </Stack>
  );
}
