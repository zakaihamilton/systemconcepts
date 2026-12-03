import ArrowDownwardIcon from "@icons/svg/ArrowDownward.svg";
import ArrowUpwardIcon from "@icons/svg/ArrowUpward.svg";
import ExpandMoreIcon from "@icons/svg/ExpandMore.svg";
import ImportExportIcon from "@icons/svg/ImportExport.svg";
import Button from "@ui/Button";
import Typography from "@ui/Typography";
import { fetchJSON } from "@util/api/fetch";
import { useTranslations } from "@util/domain/translations";
import MenuWidget from "@widgets/Menu";
import type { FormEvent } from "react";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import styles from "./PerministerRoster.module.css";

type ProductRole = { id: string; name: string; role: string };
type RosterPerson = {
	subjectId?: string;
	invitationId?: string;
	email: string | null;
	firstName?: string | null;
	lastName?: string | null;
	status: "active" | "pending";
	membershipRole: "owner" | "admin" | "member";
	role: string | null;
	roleId: string | null;
	emailVerified?: boolean;
	expiresAt?: string;
};
type RetainedUser = {
	id: string;
	firstName: string;
	lastName: string;
	email: string;
};
type Roster = {
	members: RosterPerson[];
	invitations: RosterPerson[];
	roles: ProductRole[];
	retainedLocalUsers: RetainedUser[];
};

const ROLE_IDS = ["visitor", "student", "upper", "teacher", "admin"];
type SortKey = "name" | "email" | "status" | "membershipRole" | "role" | "id";
type SortDirection = "asc" | "desc";

type DropdownOption = { value: string; label: string };

function RosterDropdown({
	label,
	value,
	options,
	placeholder,
	disabled = false,
	onChange,
}: {
	label: string;
	value: string;
	options: DropdownOption[];
	placeholder: string;
	disabled?: boolean;
	onChange: (value: string) => void;
}) {
	const [open, setOpen] = useState(false);
	const menuId = `roster-dropdown-${useId().replace(/:/g, "")}`;
	const selectedLabel =
		options.find((option) => option.value === value)?.label || placeholder;
	const items = options.map((option) => ({
		id: option.value,
		name: option.label,
		onClick: () => onChange(option.value),
	}));

	return (
		<div className={styles.dropdown}>
			<MenuWidget
				items={items}
				selected={value}
				onVisible={setOpen}
				id={menuId}
			>
				<button
					type="button"
					className={styles.dropdownTrigger}
					disabled={disabled}
					aria-label={`${label}: ${selectedLabel}`}
					aria-haspopup="menu"
					aria-expanded={open}
					aria-controls={open ? menuId : undefined}
				>
					<span>{selectedLabel}</span>
					<ExpandMoreIcon aria-hidden="true" />
				</button>
			</MenuWidget>
		</div>
	);
}

function requestError(error: unknown, translations: Record<string, string>) {
	if (error === 401)
		return translations.PERMINISTER_SIGN_IN_AGAIN || "Please sign in again.";
	if (error === 403)
		return (
			translations.PERMINISTER_ROSTER_FORBIDDEN ||
			"Only Perminister product Owners and Admins can manage this roster."
		);
	if (error === 503)
		return (
			translations.PERMINISTER_ROSTER_UNAVAILABLE ||
			"Perminister is unavailable. Try again shortly."
		);
	return translations.PERMINISTER_ROSTER_ERROR || "The roster request failed.";
}

export default function PerministerRoster() {
	const translations = useTranslations();
	const [roster, setRoster] = useState<Roster | null>(null);
	const [loading, setLoading] = useState(true);
	const [loadError, setLoadError] = useState("");
	const [notice, setNotice] = useState("");
	const [email, setEmail] = useState("");
	const [newRole, setNewRole] = useState("");
	const [filter, setFilter] = useState("");
	const [sortBy, setSortBy] = useState<SortKey>("name");
	const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
	const [retainedSortBy, setRetainedSortBy] = useState<"name" | "email" | "id">(
		"name",
	);
	const [retainedSortDirection, setRetainedSortDirection] =
		useState<SortDirection>("asc");
	const [draftRoles, setDraftRoles] = useState<Record<string, string>>({});
	const [busyKey, setBusyKey] = useState("");
	const collator = useMemo(
		() => new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }),
		[],
	);

	const load = useCallback(async () => {
		setLoading(true);
		setLoadError("");
		try {
			const data = await fetchJSON("/api/admin/members");
			setRoster(data);
			setDraftRoles({});
		} catch (error) {
			setLoadError(requestError(error, translations));
		} finally {
			setLoading(false);
		}
	}, [translations]);

	useEffect(() => {
		void load();
	}, [load]);

	const roles = useMemo(
		() => (roster?.roles ?? []).filter((role) => ROLE_IDS.includes(role.role)),
		[roster],
	);
	const matchesFilter = useCallback(
		(person: RosterPerson | RetainedUser) => {
			const search = filter.trim().toLowerCase();
			if (!search) return true;
			return `${person.firstName ?? ""} ${person.lastName ?? ""} ${person.email ?? ""} ${"id" in person ? person.id : ""}`
				.toLowerCase()
				.includes(search);
		},
		[filter],
	);

	const roleLabel = (role: string | null) => {
		if (!role || !ROLE_IDS.includes(role)) {
			return translations.PERMINISTER_UNASSIGNED || "Unassigned";
		}
		return (
			translations[role.toUpperCase()] ||
			roles.find((item) => item.role === role)?.name ||
			role
		);
	};
	const managementRoleLabel = (role: string) =>
		translations[`PERMINISTER_ACCESS_${role.toUpperCase()}`] ||
		role.slice(0, 1).toUpperCase() + role.slice(1);
	const columnLabels = {
		name: translations.NAME || "Name",
		email: translations.EMAIL_ADDRESS || "Email",
		status: translations.STATUS || "Status",
		membershipRole:
			translations.PERMINISTER_COLUMN_PRODUCT_ACCESS || "Product access",
		role:
			translations.PERMINISTER_SYSTEM_CONCEPTS_ROLE || "System Concepts role",
		id: translations.PERMINISTER_LOCAL_ID || "Local account ID",
		actions: translations.PERMINISTER_COLUMN_ACTIONS || "Actions",
	};
	const sortOptions: DropdownOption[] = [
		{ value: "name", label: columnLabels.name },
		{ value: "email", label: columnLabels.email },
		{ value: "status", label: columnLabels.status },
		{ value: "membershipRole", label: columnLabels.membershipRole },
		{ value: "role", label: columnLabels.role },
	];
	const retainedSortOptions: DropdownOption[] = [
		{ value: "name", label: columnLabels.name },
		{ value: "email", label: columnLabels.email },
		{ value: "id", label: columnLabels.id },
	];
	const getSortValue = (
		person: RosterPerson | RetainedUser,
		key: SortKey,
	): string => {
		const name = [person.firstName, person.lastName]
			.filter(Boolean)
			.join(" ")
			.trim();
		switch (key) {
			case "name":
				return name || person.email || ("id" in person ? person.id : "");
			case "email":
				return person.email || "";
			case "status":
				return "status" in person ? person.status : "";
			case "membershipRole":
				return "membershipRole" in person
					? managementRoleLabel(person.membershipRole)
					: "";
			case "role":
				return "role" in person ? roleLabel(person.role) : "";
			case "id":
				return "id" in person ? person.id : "";
			default:
				return "";
		}
	};
	const sortRows = <T extends RosterPerson | RetainedUser>(
		people: T[],
		key: SortKey = sortBy,
		direction: SortDirection = sortDirection,
	) =>
		[...people].sort((left, right) => {
			const comparison = collator.compare(
				getSortValue(left, key),
				getSortValue(right, key),
			);
			return direction === "asc" ? comparison : -comparison;
		});
	const changeSort = (key: SortKey) => {
		if (sortBy === key) {
			setSortDirection((direction) => (direction === "asc" ? "desc" : "asc"));
		} else {
			setSortBy(key);
			setSortDirection("asc");
		}
	};
	const selectSort = (key: SortKey) => {
		if (sortBy !== key) {
			setSortBy(key);
			setSortDirection("asc");
		}
	};
	const changeRetainedSort = (key: SortKey) => {
		if (key !== "name" && key !== "email" && key !== "id") return;
		if (retainedSortBy === key) {
			setRetainedSortDirection((direction) =>
				direction === "asc" ? "desc" : "asc",
			);
		} else {
			setRetainedSortBy(key);
			setRetainedSortDirection("asc");
		}
	};
	const selectRetainedSort = (key: SortKey) => {
		if (key !== "name" && key !== "email" && key !== "id") return;
		if (retainedSortBy !== key) {
			setRetainedSortBy(key);
			setRetainedSortDirection("asc");
		}
	};

	const onAdd = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (!newRole || busyKey) return;
		setBusyKey("add");
		setNotice("");
		try {
			const result = await fetchJSON("/api/admin/members", {
				method: "POST",
				body: JSON.stringify({ email: email.trim(), role: newRole }),
			});
			setEmail("");
			setNewRole("");
			setNotice(
				result?.status === "invited"
					? translations.PERMINISTER_INVITATION_SENT || "Invitation sent."
					: translations.PERMINISTER_MEMBER_ADDED ||
							"Existing account added to the product.",
			);
			await load();
		} catch (error) {
			setNotice(requestError(error, translations));
		} finally {
			setBusyKey("");
		}
	};

	const saveRole = async (person: RosterPerson, key: string) => {
		const role = draftRoles[key];
		if (!role || busyKey) return;
		setBusyKey(key);
		setNotice("");
		try {
			const id = person.invitationId
				? `invitation:${person.invitationId}`
				: person.subjectId;
			await fetchJSON(`/api/admin/members/${encodeURIComponent(id || "")}`, {
				method: "PATCH",
				body: JSON.stringify({ role }),
			});
			setNotice(
				translations.PERMINISTER_ROLE_SAVED || "System Concepts role saved.",
			);
			await load();
		} catch (error) {
			setNotice(requestError(error, translations));
		} finally {
			setBusyKey("");
		}
	};

	const removePerson = async (person: RosterPerson) => {
		const isInvitation = !!person.invitationId;
		const title = isInvitation
			? translations.PERMINISTER_CANCEL_INVITATION_CONFIRM ||
				"Cancel this invitation?"
			: translations.PERMINISTER_REMOVE_MEMBER_CONFIRM ||
				"Remove this product member? Their System Concepts profile and data will be retained.";
		if (!window.confirm(title) || busyKey) return;
		const key = person.invitationId
			? `invitation:${person.invitationId}`
			: person.subjectId || person.email || "member";
		setBusyKey(key);
		setNotice("");
		try {
			await fetchJSON(`/api/admin/members/${encodeURIComponent(key)}`, {
				method: "DELETE",
			});
			setNotice(
				isInvitation
					? translations.PERMINISTER_INVITATION_CANCELLED ||
							"Invitation cancelled."
					: translations.PERMINISTER_MEMBER_REMOVED ||
							"Product access removed. Local data was retained.",
			);
			await load();
		} catch (error) {
			setNotice(requestError(error, translations));
		} finally {
			setBusyKey("");
		}
	};

	const purgeLocalUser = async (user: RetainedUser) => {
		const confirmation =
			translations.PERMINISTER_PURGE_CONFIRM ||
			`Permanently delete ${user.email || user.id}'s local profile, personal data, files, and sessions? This does not change Perminister membership.`;
		if (!window.confirm(confirmation) || busyKey) return;
		setBusyKey(`purge:${user.id}`);
		setNotice("");
		try {
			await fetchJSON(`/api/admin/local-users/${encodeURIComponent(user.id)}`, {
				method: "DELETE",
			});
			setNotice(
				translations.PERMINISTER_LOCAL_DATA_PURGED ||
					"Local profile and personal data purged.",
			);
			await load();
		} catch (error) {
			setNotice(requestError(error, translations));
		} finally {
			setBusyKey("");
		}
	};

	if (loading && !roster) {
		return (
			<div className={styles.state}>{translations.LOADING || "Loading…"}</div>
		);
	}
	if (loadError && !roster) {
		return (
			<section className={styles.root}>
				<Typography component="h1" variant="h4" className={styles.title}>
					{translations.USERS || "Members"}
				</Typography>
				<div className={styles.error} role="alert">
					{loadError}
				</div>
			</section>
		);
	}
	if (!roster) return null;

	const renderRoleControl = (person: RosterPerson, key: string) => {
		const selectedRole = draftRoles[key] ?? person.role ?? "";
		const disabled = !!busyKey || !roles.length;
		const roleName =
			translations.PERMINISTER_SYSTEM_CONCEPTS_ROLE || "System Concepts role";
		return (
			<div className={styles.roleEditor}>
				<RosterDropdown
					label={`${roleName} ${
						[person.firstName, person.lastName].filter(Boolean).join(" ") ||
						person.email ||
						""
					}`}
					value={selectedRole}
					options={roles.map((role) => ({
						value: role.role,
						label: roleLabel(role.role),
					}))}
					placeholder={
						person.role
							? roleLabel(person.role)
							: translations.PERMINISTER_UNASSIGNED || "Unassigned"
					}
					disabled={disabled}
					onChange={(value) =>
						setDraftRoles((current) => ({
							...current,
							[key]: value,
						}))
					}
				/>
			</div>
		);
	};

	const renderPersonRow = (person: RosterPerson, invitation = false) => {
		const key = invitation
			? `invitation:${person.invitationId}`
			: `member:${person.subjectId}`;
		const displayName = [person.firstName, person.lastName]
			.filter(Boolean)
			.join(" ")
			.trim();
		const emailValue = person.email || "";
		const saveDisabled =
			!!busyKey || !draftRoles[key] || draftRoles[key] === person.role;
		return (
			<tr key={key}>
				<td data-column="name" data-label={columnLabels.name}>
					<strong className={styles.personName}>
						{displayName || emailValue || "—"}
					</strong>
				</td>
				<td data-column="email" data-label={columnLabels.email}>
					<span className={styles.emailValue}>{emailValue || "—"}</span>
					{person.status === "active" && (
						<small className={styles.emailStatus}>
							{person.emailVerified
								? translations.PERMINISTER_VERIFIED_EMAIL || "Verified email"
								: translations.PERMINISTER_EMAIL_UNVERIFIED ||
									"Email not verified"}
						</small>
					)}
				</td>
				<td data-column="status" data-label={columnLabels.status}>
					{person.status === "active"
						? translations.PERMINISTER_ACTIVE || "Active"
						: translations.PERMINISTER_PENDING || "Pending invitation"}
				</td>
				<td
					data-column="membershipRole"
					data-label={columnLabels.membershipRole}
				>
					{managementRoleLabel(person.membershipRole)}
				</td>
				<td data-column="role" data-label={columnLabels.role}>
					{renderRoleControl(person, key)}
				</td>
				<td data-column="actions" data-label={columnLabels.actions}>
					<div className={`${styles.actions} ${styles.memberActions}`}>
						<Button
							variant="outlined"
							size="small"
							className={styles.actionButton}
							disabled={saveDisabled}
							aria-label={`${translations.SAVE || "Save"} ${displayName || emailValue}`}
							onClick={() => void saveRole(person, key)}
						>
							{translations.SAVE || "Save"}
						</Button>
						<Button
							variant="outlined"
							color="secondary"
							size="small"
							className={styles.actionButton}
							disabled={!!busyKey}
							aria-label={`${invitation ? translations.PERMINISTER_CANCEL_INVITATION || "Cancel invitation" : translations.PERMINISTER_REMOVE_MEMBER || "Remove member"} ${displayName || emailValue}`}
							onClick={() => void removePerson(person)}
						>
							{invitation
								? translations.PERMINISTER_CANCEL_INVITATION ||
									"Cancel invitation"
								: translations.PERMINISTER_REMOVE_MEMBER || "Remove member"}
						</Button>
					</div>
				</td>
			</tr>
		);
	};

	const renderSortHeader = (
		key: SortKey,
		label: string,
		activeKey: SortKey,
		direction: SortDirection,
		onSort: (key: SortKey) => void,
	) => (
		<th
			scope="col"
			aria-sort={
				activeKey === key
					? direction === "asc"
						? "ascending"
						: "descending"
					: "none"
			}
		>
			<button
				type="button"
				className={styles.sortButton}
				onClick={() => onSort(key)}
			>
				<span>{label}</span>
				{activeKey === key ? (
					direction === "asc" ? (
						<ArrowUpwardIcon aria-hidden="true" />
					) : (
						<ArrowDownwardIcon aria-hidden="true" />
					)
				) : (
					<ImportExportIcon aria-hidden="true" />
				)}
			</button>
		</th>
	);

	const activeMembers = sortRows(roster.members.filter(matchesFilter));
	const pendingInvitations = sortRows(roster.invitations.filter(matchesFilter));
	const retainedUsers = sortRows(
		roster.retainedLocalUsers.filter(matchesFilter),
		retainedSortBy,
		retainedSortDirection,
	);
	const roleChoicesReady = roles.length > 0;
	const sortLabel = translations.PERMINISTER_SORT_BY || "Sort by";

	const renderMemberTable = (
		people: RosterPerson[],
		tableLabel: string,
		emptyMessage: string,
		invitation = false,
	) =>
		people.length === 0 ? (
			<p className={styles.empty}>{emptyMessage}</p>
		) : (
			<>
				<div className={styles.mobileSort}>
					<span>{sortLabel}</span>
					<RosterDropdown
						label={sortLabel}
						value={sortBy}
						options={sortOptions}
						placeholder={columnLabels.name}
						onChange={(value) => selectSort(value as SortKey)}
					/>
				</div>
				<div className={styles.tableWrap}>
					<table className={styles.table} aria-label={tableLabel}>
						<thead>
							<tr>
								{renderSortHeader(
									"name",
									columnLabels.name,
									sortBy,
									sortDirection,
									changeSort,
								)}
								{renderSortHeader(
									"email",
									columnLabels.email,
									sortBy,
									sortDirection,
									changeSort,
								)}
								{renderSortHeader(
									"status",
									columnLabels.status,
									sortBy,
									sortDirection,
									changeSort,
								)}
								{renderSortHeader(
									"membershipRole",
									columnLabels.membershipRole,
									sortBy,
									sortDirection,
									changeSort,
								)}
								{renderSortHeader(
									"role",
									columnLabels.role,
									sortBy,
									sortDirection,
									changeSort,
								)}
								<th scope="col">{columnLabels.actions}</th>
							</tr>
						</thead>
						<tbody>
							{people.map((person) => renderPersonRow(person, invitation))}
						</tbody>
					</table>
				</div>
			</>
		);

	const renderRetainedTable = () =>
		retainedUsers.length === 0 ? (
			<p className={styles.empty}>
				{translations.PERMINISTER_NO_RETAINED_USERS ||
					"No retained local profiles match this filter."}
			</p>
		) : (
			<>
				<div className={styles.mobileSort}>
					<span>{sortLabel}</span>
					<RosterDropdown
						label={sortLabel}
						value={retainedSortBy}
						options={retainedSortOptions}
						placeholder={columnLabels.name}
						onChange={(value) => selectRetainedSort(value as SortKey)}
					/>
				</div>
				<div className={styles.tableWrap}>
					<table
						className={`${styles.table} ${styles.retainedTable}`}
						aria-label={
							translations.PERMINISTER_RETAINED_DATA || "Retained local data"
						}
					>
						<thead>
							<tr>
								{renderSortHeader(
									"name",
									columnLabels.name,
									retainedSortBy,
									retainedSortDirection,
									changeRetainedSort,
								)}
								{renderSortHeader(
									"email",
									columnLabels.email,
									retainedSortBy,
									retainedSortDirection,
									changeRetainedSort,
								)}
								{renderSortHeader(
									"id",
									columnLabels.id,
									retainedSortBy,
									retainedSortDirection,
									changeRetainedSort,
								)}
								<th scope="col">{columnLabels.actions}</th>
							</tr>
						</thead>
						<tbody>
							{retainedUsers.map((user) => {
								const name =
									[user.firstName, user.lastName].filter(Boolean).join(" ") ||
									user.email ||
									user.id;
								return (
									<tr key={user.id}>
										<td data-column="name" data-label={columnLabels.name}>
											<strong className={styles.personName}>{name}</strong>
										</td>
										<td data-column="email" data-label={columnLabels.email}>
											<span className={styles.emailValue}>
												{user.email || "—"}
											</span>
										</td>
										<td data-column="id" data-label={columnLabels.id}>
											<span className={styles.localId}>{user.id}</span>
										</td>
										<td data-column="actions" data-label={columnLabels.actions}>
											<div className={styles.actions}>
												<Button
													variant="outlined"
													color="secondary"
													size="small"
													className={styles.actionButton}
													disabled={!!busyKey}
													aria-label={`${translations.PERMINISTER_PURGE_LOCAL_DATA || "Purge local data"} ${user.email || user.id}`}
													onClick={() => void purgeLocalUser(user)}
												>
													{translations.PERMINISTER_PURGE_LOCAL_DATA ||
														"Purge local data"}
												</Button>
											</div>
										</td>
									</tr>
								);
							})}
						</tbody>
					</table>
				</div>
			</>
		);

	return (
		<main className={styles.root}>
			<header className={styles.header}>
				<div>
					<Typography component="h1" variant="h4" className={styles.title}>
						{translations.USERS || "Members"}
					</Typography>
					<p>
						{translations.PERMINISTER_ROSTER_DESCRIPTION ||
							"Manage System Concepts access through Perminister. Product Owner and Admin access is shown separately from each person's System Concepts role."}
					</p>
				</div>
				<Button
					variant="outlined"
					onClick={() => void load()}
					disabled={loading || !!busyKey}
				>
					{translations.REFRESH || "Refresh"}
				</Button>
			</header>

			{notice && (
				<div className={styles.notice} role="status">
					{notice}
				</div>
			)}
			{loadError && (
				<div className={styles.error} role="alert">
					{loadError}
				</div>
			)}
			{!roleChoicesReady && (
				<div className={styles.error} role="alert">
					{translations.PERMINISTER_ROLES_MISSING ||
						"No supported System Concepts product roles are configured in Perminister."}
				</div>
			)}

			<section className={styles.card} aria-labelledby="add-member-heading">
				<h2 id="add-member-heading">
					{translations.PERMINISTER_ADD_MEMBER || "Add a member"}
				</h2>
				<p>
					{translations.PERMINISTER_ADD_MEMBER_HELP ||
						"An existing verified account gets immediate access. Other addresses receive a Perminister invitation. New invitees get Perminister product access as Member."}
				</p>
				<form className={styles.addForm} onSubmit={onAdd}>
					<label>
						<span>{translations.EMAIL_ADDRESS || "Email address"}</span>
						<input
							type="email"
							required
							maxLength={320}
							value={email}
							onChange={(event) => setEmail(event.target.value)}
							placeholder="teammate@example.com"
						/>
					</label>
					<label>
						<span>
							{translations.PERMINISTER_SYSTEM_CONCEPTS_ROLE ||
								"System Concepts role"}
						</span>
						<RosterDropdown
							label={
								translations.PERMINISTER_SYSTEM_CONCEPTS_ROLE ||
								"System Concepts role"
							}
							value={newRole}
							options={roles.map((role) => ({
								value: role.role,
								label: roleLabel(role.role),
							}))}
							placeholder={
								translations.PERMINISTER_CHOOSE_ROLE || "Choose a role"
							}
							disabled={!roleChoicesReady || !!busyKey}
							onChange={setNewRole}
						/>
					</label>
					<Button
						type="submit"
						variant="contained"
						disabled={
							!email.trim() || !newRole || !roleChoicesReady || !!busyKey
						}
					>
						{translations.PERMINISTER_ADD || "Add account"}
					</Button>
				</form>
				<p className={styles.note}>
					{translations.PERMINISTER_ACCESS_ROLE_NOTE ||
						"Perminister product-management access stays Member for new invitees. It is separate from the System Concepts role above."}
				</p>
			</section>

			<section
				className={styles.card}
				aria-labelledby="product-members-heading"
			>
				<div className={styles.sectionHeader}>
					<div>
						<h2 id="product-members-heading">
							{translations.PERMINISTER_PRODUCT_MEMBERS || "Product members"}
						</h2>
						<p>
							{activeMembers.length} / {roster.members.length}{" "}
							{translations.PERMINISTER_ACTIVE_MEMBERS || "active members"}
						</p>
					</div>
					<label className={styles.search}>
						<span className={styles.srOnly}>
							{translations.SEARCH || "Search members"}
						</span>
						<input
							value={filter}
							onChange={(event) => setFilter(event.target.value)}
							placeholder={
								translations.PERMINISTER_FILTER_MEMBERS ||
								"Filter by name, email, or ID"
							}
						/>
					</label>
				</div>
				{renderMemberTable(
					activeMembers,
					translations.PERMINISTER_PRODUCT_MEMBERS || "Product members",
					translations.PERMINISTER_NO_MEMBERS ||
						"No active members match this filter.",
				)}
			</section>

			<section className={styles.card} aria-labelledby="pending-heading">
				<div className={styles.sectionHeader}>
					<div>
						<h2 id="pending-heading">
							{translations.PERMINISTER_PENDING_INVITATIONS ||
								"Pending invitations"}
						</h2>
						<p>
							{pendingInvitations.length}{" "}
							{translations.PERMINISTER_INVITATIONS || "invitations"}
						</p>
					</div>
				</div>
				{renderMemberTable(
					pendingInvitations,
					translations.PERMINISTER_PENDING_INVITATIONS || "Pending invitations",
					translations.PERMINISTER_NO_INVITATIONS ||
						"No pending invitations match this filter.",
					true,
				)}
			</section>

			<section className={styles.card} aria-labelledby="retained-heading">
				<div className={styles.sectionHeader}>
					<div>
						<h2 id="retained-heading">
							{translations.PERMINISTER_RETAINED_DATA || "Retained local data"}
						</h2>
						<p>
							{translations.PERMINISTER_RETAINED_DATA_HELP ||
								"Profiles and personal data remain here after Perminister product access is removed."}
						</p>
					</div>
				</div>
				{renderRetainedTable()}
			</section>
		</main>
	);
}
