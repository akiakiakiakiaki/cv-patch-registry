import Avatar from "@mui/material/Avatar";
import PersonIcon from "@mui/icons-material/Person";

/**
 * An account's round picture, or the default person icon without one. Decorative: the name is always shown or
 * read next to it.
 */
export function PersonAvatar({ image, size = 24 }: { image?: string | null; size?: number }) {
  return (
    <Avatar
      src={image ?? undefined}
      alt=""
      aria-hidden
      sx={{ width: size, height: size, bgcolor: "primary.main", color: "primary.contrastText" }}
    >
      <PersonIcon sx={{ fontSize: Math.round(size * 0.75) }} />
    </Avatar>
  );
}
