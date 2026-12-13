import { getMonthNames, getYearNames } from "@util/data/date";

export const SCHEDULE_YEAR_START = 2015;

export function getScheduleYearRange(currentYear = new Date().getFullYear()) {
	let yearEnd = new Date().getFullYear() + 2;
	if (yearEnd < SCHEDULE_YEAR_START) {
		yearEnd = SCHEDULE_YEAR_START + 1;
	}
	return {
		yearStart: SCHEDULE_YEAR_START,
		yearEnd: Math.max(yearEnd, currentYear),
	};
}

export function getScheduleMonthItems(date: any, formatter: any) {
	return getMonthNames(date, formatter).map((name, index) => ({
		id: index + 1,
		name,
	}));
}

export function getScheduleYearItems(
	date: any,
	formatter: any,
	yearStart: number,
	yearEnd: number,
) {
	return getYearNames(date, formatter, yearStart, yearEnd).map(
		(name, index) => ({
			id: yearStart + index,
			name,
		}),
	);
}
