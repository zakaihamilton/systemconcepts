import Input from "@widgets/Input";

export default function YearSelect({ label, items, state, ...props }: any) {
	return (
		<Input
			{...props}
			select={true}
			label={label}
			helperText=""
			fullWidth={false}
			items={items}
			state={state}
		/>
	);
}
