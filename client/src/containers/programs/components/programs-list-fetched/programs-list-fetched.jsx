import { Button, Snippet, Spinner, Stack } from "@/components";

import { ProgramSnippet } from "../index";

const ProgramsList = ({ programs, downloading, getPrograms, openModal }) => {
	const viewProgram = (program) => openModal({ mode: "program", data: program });

	return (
		<Stack compact>
			{programs.map((program) => {
				return (
					<ProgramSnippet
						isFetched
						key={program.id}
						program={program}
						open={() => viewProgram(program)}
					/>
				);
			})}

			{downloading ? (
				<Snippet>
					<Spinner />
				</Snippet>
			) : (
				<Button text="More" handler={getPrograms} />
			)}
		</Stack>
	);
};

export default ProgramsList;
