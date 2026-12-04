// The field icons. A field stores a key (`^[a-z0-9-]{1,30}$`, ADR 0021), never an image URL; this maps the key to the
// bundled image and the size it looks right at. An unknown key (from a newer app version, or a hand-made program) gets
// the default icon, so nothing breaks.
import absIcon from "./field/abs.png";
import armsIcon from "./field/arms.png";
import backIcon from "./field/back.png";
import calvesIcon from "./field/calves.png";
import cardioIcon from "./field/cardio.png";
import chestIcon from "./field/chest.png";
import glutesIcon from "./field/glutes.png";
import quadsIcon from "./field/quads.png";

export interface FieldIcon {
	url: string;
	/** A CSS percentage the image is scaled to inside its box, e.g. "75%". */
	size?: string;
}

export const FIELD_ICONS: Record<string, FieldIcon> = {
	cardio: { url: cardioIcon },
	arms: { url: armsIcon, size: "75%" },
	chest: { url: chestIcon },
	core: { url: absIcon, size: "80%" },
	back: { url: backIcon, size: "85%" },
	glutes: { url: glutesIcon, size: "75%" },
	quads: { url: quadsIcon },
	calves: { url: calvesIcon, size: "85%" },
};

export const DEFAULT_ICON_KEY = "cardio";

export const iconKeys = Object.keys(FIELD_ICONS);

export function getFieldIcon(key: string | undefined): FieldIcon {
	return (key && FIELD_ICONS[key]) || FIELD_ICONS[DEFAULT_ICON_KEY]!;
}
