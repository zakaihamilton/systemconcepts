import VpnKeyIcon from "@icons/svg/VpnKey.svg";
import Grid from "@ui/Grid";
import Input from "@widgets/Input";

type AccountPasswordInputProps = {
	state: any;
	label: string;
	name: string;
	id: string;
	autoComplete: string;
	validate: boolean;
	onValidate: (value: string) => string;
	onSubmit?: () => void;
};

export default function AccountPasswordInput({
	state,
	label,
	name,
	id,
	autoComplete,
	validate,
	onValidate,
	onSubmit,
}: AccountPasswordInputProps) {
	const onKeyDown = onSubmit
		? (event: any) => {
				if (event.keyCode === 13) onSubmit();
			}
		: undefined;
	return (
		<Grid size={12}>
			<Input
				state={state}
				required
				name={name}
				label={label}
				type="password"
				id={id}
				autoComplete={autoComplete}
				validate={validate}
				onValidate={onValidate}
				icon={<VpnKeyIcon />}
				onKeyDown={onKeyDown}
				background={true}
			/>
		</Grid>
	);
}
