import { Stack, TextArea, TextInput } from "@/components";

interface DescriptionSectionProps {
	name: string;
	description: string;
	handleEditName: (name: string) => void;
	setDescription: (description: string) => void;
}

export const DescriptionSection = ({
	name,
	description,
	handleEditName,
	setDescription,
}: DescriptionSectionProps) => (
	<Stack compact>
		<TextInput name="name" label="name" value={name} handler={handleEditName} />
		<TextArea
			name="description"
			label="description"
			value={description}
			handler={setDescription}
			cols={30}
			rows={10}
		/>
	</Stack>
);
