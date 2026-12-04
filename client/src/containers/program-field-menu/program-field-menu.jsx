import { useAlert } from "@/contexts/alert";
import { replaceField } from "@/data/program-fields";
import { useState } from "react";

import { Button, Heading, Menu, Row, Stack } from "@/components";

import { DescriptionSection, IconPicker, LevelsSection, ParamsSection } from "./components";
import { isUnique, validateField } from "./program-field-menu.utils";

const tabsList = [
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

const ProgramFieldMenu = ({ program, field, closeModal, modifyProgram }) => {
	const { showAlert } = useAlert();

	const [name, setName] = useState(field.name || "");
	const [description, setDescription] = useState(field.description || "");
	const [levels, setLevels] = useState(field.levels || []);
	const [params, setParams] = useState(field.params || []);
	const [icon, setIcon] = useState(field.icon);

	const [tab, setTab] = useState(tabsList[0]);

	const switchTabs = (e, tab) => {
		// e.preventDefault();
		setTab(tab);
	};

	const handleSubmit = (e) => {
		e.preventDefault();
		const problem = validateField({ name, description, levels, params });
		if (problem) return showAlert(problem);
		// The id stays, so the field's log entries stay with it
		const newField = { id: field.id, name, levels, params, icon };
		if (description) newField.description = description;
		modifyProgram(program, { fields: replaceField(program.fields, field.id, newField) });
		closeModal();
	};

	const handleEditName = (val) => {
		const others = program.fields.filter((f) => f.id !== field.id);
		if (isUnique(val, others, "name")) setName(val);
		else alert("Names must be unique.");
	};

	const isTabActive = (aTab) => aTab === tab;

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
