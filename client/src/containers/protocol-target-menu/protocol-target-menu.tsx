import { useAlert } from "@/contexts/alert";
import { MAX_TARGETS, addTarget, replaceTarget } from "@/data/protocol-targets";
import type { Target } from "@/data/protocol-targets";
import type { SavedProtocol } from "@/data/protocols";
import type { ProtocolData } from "@workout-optimizer/shared";
import { useState } from "react";
import type { MouseEvent, ReactNode } from "react";

import { Button, Heading, Menu, Row, Stack } from "@/components";
import { cleanInput } from "@/utils/text";

import { DescriptionSection, IconPicker, LevelsSection, MetricsSection } from "./components";
import { renewRetypedIds, validateTarget } from "./protocol-target-menu.utils";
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
	/** A blank target from Add target, not in the protocol until Save (P-17). */
	isNew: boolean;
	closeModal: () => void;
	modifyProtocol: (protocol: SavedProtocol, changes: Partial<ProtocolData>) => void;
}

const ProtocolTargetMenu = ({
	protocol,
	target,
	isNew,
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
		const otherNames = protocol.targets.filter((f) => f.id !== target.id).map((f) => f.name);
		const problem = validateTarget({ name, description, levels, metrics }, otherNames);
		if (problem) return showAlert(problem);
		// The id stays, so the target's entries stay with it. The fields the menu doesn't edit (hidden) come from the
		// target as saved now, so a Hide made meanwhile (another tab, a sync) isn't undone
		const live = protocol.targets.find((f) => f.id === target.id) ?? target;
		const newTarget: Target = {
			...live,
			name,
			levels,
			// Against the target as saved now: a type change synced meanwhile is overwritten, as the whole target is
			metrics: renewRetypedIds(live.metrics, metrics),
			icon,
		};
		if (description) newTarget.description = description;
		else delete newTarget.description;
		if (isNew && protocol.targets.length >= MAX_TARGETS)
			return showAlert(`A protocol holds at most ${MAX_TARGETS} targets.`);
		// A new target goes at the end (P-17); an edited one stays in its place
		const targets = isNew
			? addTarget(protocol.targets, newTarget)
			: replaceTarget(protocol.targets, target.id, newTarget);
		modifyProtocol(protocol, { targets });
		closeModal();
	};

	// Uniqueness is checked at Save (P-25), so a name can grow through another target's name ("arms" to "arms 2")
	const handleEditName = (val: string) => setName(cleanInput(val));

	const isTabActive = (aTab: Tab) => aTab === tab;

	const menuHeader = (
		<Stack>
			<Heading>{isNew ? "Add Target" : "Edit Target"}</Heading>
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
				setDescription: (text) => setDescription(cleanInput(text, { multiline: true })),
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
