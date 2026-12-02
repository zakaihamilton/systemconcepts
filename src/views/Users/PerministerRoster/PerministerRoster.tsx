import Button from "@ui/Button";
import Typography from "@ui/Typography";
import { fetchJSON } from "@util/api/fetch";
import { useTranslations } from "@util/domain/translations";
import type { FormEvent } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import styles from "./PerministerRoster.module.css";

type ProductRole = { id: string; name: string; role: string };
type RosterPerson = {
	subjectId?: string;
	invitationId?: string;
	email: string;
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
	const [draftRoles, setDraftRoles] = useState<Record<string, string>>({});
	const [busyKey, setBusyKey] = useState("");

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
			return `${person.firstName ?? ""} ${person.lastName ?? ""} ${person.email} ${"id" in person ? person.id : ""}`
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
			: person.subjectId || person.email;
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
		return (
			<div className={styles.roleEditor}>
				<label className={styles.srOnly} htmlFor={`role-${key}`}>
					{translations.PERMINISTER_SYSTEM_CONCEPTS_ROLE ||
						"System Concepts role"}
				</label>
				<select
					id={`role-${key}`}
					value={selectedRole}
					disabled={disabled}
					onChange={(event) =>
						setDraftRoles((current) => ({
							...current,
							[key]: event.target.value,
						}))
					}
				>
					<option value="">
						{person.role
							? roleLabel(person.role)
							: translations.PERMINISTER_UNASSIGNED || "Unassigned"}
					</option>
					{roles.map((role) => (
						<option value={role.role} key={role.id}>
							{roleLabel(role.role)}
						</option>
					))}
				</select>
				<Button
					variant="outlined"
					disabled={
						disabled || !draftRoles[key] || draftRoles[key] === person.role
					}
					onClick={() => void saveRole(person, key)}
				>
					{translations.SAVE || "Save"}
				</Button>
			</div>
		);
	};

	const renderPerson = (person: RosterPerson, invitation = false) => {
		const key = invitation
			? `invitation:${person.invitationId}`
			: `member:${person.subjectId}`;
		const displayName = [person.firstName, person.lastName]
			.filter(Boolean)
			.join(" ");
		return (
			<article className={styles.person} key={key}>
				<div className={styles.identity}>
					<strong>{displayName || person.email}</strong>
					<span>{person.email}</span>
					{person.status === "active" && (
						<small>
							{person.emailVerified
								? translations.PERMINISTER_VERIFIED_EMAIL || "Verified email"
								: translations.PERMINISTER_EMAIL_UNVERIFIED ||
									"Email not verified"}
						</small>
					)}
				</div>
				<div className={styles.status}>
					<span>
						{person.status === "active"
							? translations.PERMINISTER_ACTIVE || "Active"
							: translations.PERMINISTER_PENDING || "Pending invitation"}
					</span>
					<span>{managementRoleLabel(person.membershipRole)}</span>
				</div>
				<div className={styles.appRole}>
					<span className={styles.fieldLabel}>
						{translations.PERMINISTER_SYSTEM_CONCEPTS_ROLE ||
							"System Concepts role"}
					</span>
					{renderRoleControl(person, key)}
				</div>
				<Button
					variant="outlined"
					color="secondary"
					disabled={!!busyKey}
					onClick={() => void removePerson(person)}
				>
					{invitation
						? translations.PERMINISTER_CANCEL_INVITATION || "Cancel invitation"
						: translations.PERMINISTER_REMOVE_MEMBER || "Remove member"}
				</Button>
			</article>
		);
	};

	const activeMembers = roster.members.filter(matchesFilter);
	const pendingInvitations = roster.invitations.filter(matchesFilter);
	const retainedUsers = roster.retainedLocalUsers.filter(matchesFilter);
	const roleChoicesReady = roles.length > 0;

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
						<select
							required
							value={newRole}
							onChange={(event) => setNewRole(event.target.value)}
							disabled={!roleChoicesReady}
						>
							<option value="">
								{translations.PERMINISTER_CHOOSE_ROLE || "Choose a role"}
							</option>
							{roles.map((role) => (
								<option value={role.role} key={role.id}>
									{roleLabel(role.role)}
								</option>
							))}
						</select>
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
				<div className={styles.list}>
					{activeMembers.map((person) => renderPerson(person))}
					{activeMembers.length === 0 && (
						<p className={styles.empty}>
							{translations.PERMINISTER_NO_MEMBERS ||
								"No active members match this filter."}
						</p>
					)}
				</div>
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
				<div className={styles.list}>
					{pendingInvitations.map((person) => renderPerson(person, true))}
					{pendingInvitations.length === 0 && (
						<p className={styles.empty}>
							{translations.PERMINISTER_NO_INVITATIONS ||
								"No pending invitations match this filter."}
						</p>
					)}
				</div>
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
				<div className={styles.list}>
					{retainedUsers.map((user) => (
						<article className={styles.person} key={user.id}>
							<div className={styles.identity}>
								<strong>
									{[user.firstName, user.lastName].filter(Boolean).join(" ") ||
										user.email ||
										user.id}
								</strong>
								<span>{user.email}</span>
								<small>
									{translations.PERMINISTER_LOCAL_ID || "Local account ID"}:{" "}
									{user.id}
								</small>
							</div>
							<p className={styles.note}>
								{translations.PERMINISTER_PURGE_WARNING ||
									"Purge deletes this profile, personal data, files, and local sessions. It does not change Perminister membership."}
							</p>
							<Button
								variant="outlined"
								color="secondary"
								disabled={!!busyKey}
								onClick={() => void purgeLocalUser(user)}
							>
								{translations.PERMINISTER_PURGE_LOCAL_DATA ||
									"Purge local data"}
							</Button>
						</article>
					))}
					{retainedUsers.length === 0 && (
						<p className={styles.empty}>
							{translations.PERMINISTER_NO_RETAINED_USERS ||
								"No retained local profiles match this filter."}
						</p>
					)}
				</div>
			</section>
		</main>
	);
}
