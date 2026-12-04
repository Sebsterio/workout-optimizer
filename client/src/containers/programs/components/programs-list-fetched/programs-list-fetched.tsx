import type { ModalData, ModalMode } from "@/contexts/modal";
import type { PublicProgram } from "@workout-optimizer/shared";

import { Button, Snippet, Spinner, Stack } from "@/components";

import { ProgramSnippet } from "../index";

interface ProgramsListFetchedProps {
	programs: PublicProgram[];
	downloading: boolean;
	getPrograms: () => void;
	openModal: (modal: { mode: ModalMode; data: ModalData }) => void;
}

const ProgramsList = ({
	programs,
	downloading,
	getPrograms,
	openModal,
}: ProgramsListFetchedProps) => {
	const viewProgram = (program: PublicProgram) => openModal({ mode: "program", data: program });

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
