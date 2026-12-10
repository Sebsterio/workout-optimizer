import { useAlert } from "@/contexts/alert";
import { replaceTarget } from "@/data/protocol-targets";
import type { Target } from "@/data/protocol-targets";
import type { SavedProtocol } from "@/data/protocols";
import type { ProtocolData } from "@workout-optimizer/shared";
import { useState } from "react";
import type { MouseEvent, ReactNode } from "react";

import { Button, Heading, Menu, Row, Stack } from "@/components";

import { DescriptionSection, IconPicker, LevelsSection, MetricsSection } from "./components";
import { isUnique, validateTarget } from "./protocol-target-menu.utils";
import type { Level, Metric } from "./protocol-target-menu.utils";

/** Everything a tab can use; each tab's component takes the part it needs. */
interface TabProps {
	name: string;
	handleEditName: (name: string) => void;
	description: string;
	setDescription: (description: string) => void;
	icon: string;
	setIcon: (icon: string) => void;
	metrics: Metric[];
	setMetrics: (metrics: Metric[]) => void;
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
		route: "metrics",
		title: "Metrics",
		render: (props) => <MetricsSection {...props} />,
	},
	{
		route: "levels",
		title: "Levels",
		render: (props) => <LevelsSection {...props} />,
	},
];

interface ProtocolTargetMenuProps {
	protocol: SavedProtocol;
	target: Target;
	closeModal: () => void;
	modifyProtocol: (protocol: SavedProtocol, changes: Partial<ProtocolData>) => void;
}

const ProtocolTargetMenu = ({
	protocol,
	target,
	closeModal,
	modifyProtocol,
}: ProtocolTargetMenuProps) => {
	const { showAlert } = useAlert();

	const [name, setName] = useState(target.name || "");
	const [description, setDescription] = useState(target.description || "");
	const [levels, setLevels] = useState<Level[]>(target.levels || []);
	const [metrics, setMetrics] = useState<Metric[]>(target.metrics || []);
	const [icon, setIcon] = useState(target.icon);

	const [tab, setTab] = useState(tabsList[0]);

	const switchTabs = (_e: MouseEvent, tab: Tab) => {
		// e.preventDefault();
		setTab(tab);
	};

	const handleSubmit = (e: MouseEvent) => {
		e.preventDefault();
		const problem = validateTarget({ name, description, levels, metrics });
		if (problem) return showAlert(problem);
		// The id stays, so the target's entries stay with it; the fields the menu doesn't edit (hidden) stay too
		const newTarget: Target = { ...target, name, levels, metrics, icon };
		if (description) newTarget.description = description;
		else delete newTarget.description;
		modifyProtocol(protocol, { targets: replaceTarget(protocol.targets, target.id, newTarget) });
		closeModal();
	};

	const handleEditName = (val: string) => {
		const others = protocol.targets.filter((f) => f.id !== target.id);
		if (isUnique(val, others, "name")) setName(val);
		else alert("Names must be unique.");
	};

	const isTabActive = (aTab: Tab) => aTab === tab;

	const menuHeader = (
		<Stack>
			<Heading>Edit Target</Heading>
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
				metrics,
				setMetrics,
				levels,
				setLevels,
			})}
		</Menu>
	);
};

export default ProtocolTargetMenu;
