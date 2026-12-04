import type { SavedProgram } from "@/data/programs";
import type { PublicProgram } from "@workout-optimizer/shared";

import { Col, Snippet, Text } from "@/components";
import { Button } from "@/components";

/** What the list passes to a snippet. */
export interface ProgramSnippetParentProps {
	program: SavedProgram | PublicProgram;
	isFetched?: boolean;
	programsLength?: number;
	open: () => void;
}

interface ProgramSnippetProps extends ProgramSnippetParentProps {
	isSaved: boolean;
	isActivated: boolean;
	activate: () => void;
	remove: () => void;
	duplicate: () => void;
}

export const ProgramSnippet = ({
	// parent
	program,
	isFetched,
	programsLength,
	open,
	// from the container
	isSaved,
	isActivated,
	activate,
	remove,
	duplicate,
}: ProgramSnippetProps) => {
	const { id, name } = program;
	const author = "author" in program ? program.author : undefined;

	const isLastSavedProgram = id !== "standard" && programsLength === 1;
	const noSavedPrograms = id === "standard" && programsLength === 1;

	// Is in fetched array
	if (isFetched)
		return (
			<Snippet highlight={isActivated} greyedOut={isSaved || isActivated}>
				<Col>
					<Text>{name}</Text>
					<Text secondary>{author}</Text>
				</Col>

				<Button text="View" handler={open} />
			</Snippet>
		);

	// Is in saved array
	return (
		<Snippet highlight={isActivated}>
			<Text>{name}</Text>

			<Col>
				<Button
					text={isLastSavedProgram ? "Reset" : "Delete"}
					handler={remove}
					disabled={noSavedPrograms}
				/>
				<Button text="Duplicate" handler={duplicate} />
			</Col>

			<Col>
				<Button text="Edit" handler={open} />
				<Button text="Activate" handler={activate} disabled={isActivated} />
			</Col>
		</Snippet>
	);
};

export default ProgramSnippet;
