import { useAlert } from "@/contexts/alert";
import { replaceField } from "@/data/program-fields";
import type { Field } from "@/data/program-fields";
import type { SavedProgram } from "@/data/programs";
import type { ProgramData } from "@workout-optimizer/shared";
import { useState } from "react";
import type { MouseEvent, ReactNode } from "react";

import { Button, Heading, Menu, Row, Stack } from "@/components";

import { DescriptionSection, IconPicker, LevelsSection, ParamsSection } from "./components";
import { isUnique, validateField } from "./program-field-menu.utils";
import type { Level, Param } from "./program-field-menu.utils";

/** Everything a tab can use; each tab's component takes the part it needs. */
interface TabProps {
	name: string;
	handleEditName: (name: string) => void;
	description: string;
	setDescription: (description: string) => void;
	icon: string;
	setIcon: (icon: string) => void;
	params: Param[];
	setParams: (params: Param[]) => void;
	levels: Level[];
	setLevels: (levels: Level[]) => void;
}

interface Tab {
	route: string;
	title: string;
	render: (props: TabProps) => ReactNode;
}

const tabsList: Tab[] = [
	{
		route: "description",
		title: "Description",
		render: (props) => <DescriptionSection {...props} />,
	},
	{
		route: "icon",
		title: "Icon",
		render: (props) => <IconPicker {...props} />,
	},
	{
		route: "parameters",
		title: "Parameters",
		render: (props) => <ParamsSection {...props} />,
	},
	{
		route: "levels",
		title: "Levels",
		render: (props) => <LevelsSection {...props} />,
	},
];

interface ProgramFieldMenuProps {
	program: SavedProgram;
	field: Field;
	closeModal: () => void;
	modifyProgram: (program: SavedProgram, changes: Partial<ProgramData>) => void;
}

const ProgramFieldMenu = ({ program, field, closeModal, modifyProgram }: ProgramFieldMenuProps) => {
	const { showAlert } = useAlert();

	const [name, setName] = useState(field.name || "");
	const [description, setDescription] = useState(field.description || "");
	const [levels, setLevels] = useState<Level[]>(field.levels || []);
	const [params, setParams] = useState<Param[]>(field.params || []);
	const [icon, setIcon] = useState(field.icon);

	const [tab, setTab] = useState(tabsList[0]);

	const switchTabs = (_e: MouseEvent, tab: Tab) => {
		// e.preventDefault();
		setTab(tab);
	};

	const handleSubmit = (e: MouseEvent) => {
		e.preventDefault();
		const problem = validateField({ name, description, levels, params });
		if (problem) return showAlert(problem);
		// The id stays, so the field's log entries stay with it
		const newField: Field = { id: field.id, name, levels, params, icon };
		if (description) newField.description = description;
		modifyProgram(program, { fields: replaceField(program.fields, field.id, newField) });
		closeModal();
	};

	const handleEditName = (val: string) => {
		const others = program.fields.filter((f) => f.id !== field.id);
		if (isUnique(val, others, "name")) setName(val);
		else alert("Names must be unique.");
	};

	const isTabActive = (aTab: Tab) => aTab === tab;

	const menuHeader = (
		<Stack>
			<Heading>Edit Field</Heading>
			<Row>
				{tabsList.map((tab) => (
					<Button
						key={tab.title}
						handler={(e) => switchTabs(e, tab)}
						text={tab.title}
						active={isTabActive(tab)}
					/>
				))}
			</Row>
		</Stack>
	);

	const menuFooter = (
		<Row>
			<Button handler={closeModal} text="Cancel" />
			<Button handler={handleSubmit} text="Save" />
		</Row>
	);

	return (
		<Menu header={menuHeader} footer={menuFooter}>
			{/* Main content */}
			{tab.render({
				name,
				handleEditName,
				description,
				setDescription,
				icon,
				setIcon,
				params,
				setParams,
				levels,
				setLevels,
			})}
		</Menu>
	);
};

export default ProgramFieldMenu;
