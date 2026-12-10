import { Input } from "@/components";
import type { InputProps } from "@/components/input/input";

export const CustomLevelInput = (props: Omit<InputProps, "type"> & { name: string }) => (
	<Input type="number" label={props.name} column narrow {...props} />
);
