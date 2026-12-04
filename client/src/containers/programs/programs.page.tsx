import type { SavedProgram } from "@/data/programs";
import { useNavigate, useParams } from "react-router";

import { Button, Heading, Menu, Page, Row, Stack } from "@/components";
import NotFound from "@/containers/not-found";
import { PRIVATE_PROGRAMS_PATH, PUBLIC_PROGRAMS_PATH, programEditPath } from "@/routes/paths";

import { ProgramsListFetched, ProgramsListSaved } from "./components";

const ProgramsPage = ({ clearError }: { clearError: () => void }) => {
	const { list } = useParams();
	const navigate = useNavigate();

	if (list !== "private" && list !== "public") return <NotFound />;

	const openPrivateList = () => {
		clearError();
		navigate(PRIVATE_PROGRAMS_PATH, { replace: true });
	};

	const openPublicList = () => {
		clearError();
		navigate(PUBLIC_PROGRAMS_PATH, { replace: true });
	};

	const editProgram = (program: SavedProgram) => {
		clearError();
		navigate(programEditPath(program.id));
	};

	const menuHeader = (
		<Stack>
			<Heading text="Programs Page" />
			<Row>
				<Button text="Private" handler={openPrivateList} disabled={list === "private"} />
				<Button text="Public" handler={openPublicList} disabled={list === "public"} />
			</Row>
		</Stack>
	);

	return (
		<Page>
			<Menu header={menuHeader}>
				{list === "private" && <ProgramsListSaved editProgram={editProgram} />}
				{list === "public" && <ProgramsListFetched />}
			</Menu>
		</Page>
	);
};

export default ProgramsPage;
