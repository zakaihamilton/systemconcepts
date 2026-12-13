import { useEffect, useRef } from "react";

function useScheduledCallback(
	callback: any,
	delay: any,
	depends: unknown[],
	schedule: (tick: () => void, delay: any) => ReturnType<typeof setTimeout>,
	cancel: (id: ReturnType<typeof setTimeout>) => void,
) {
	const savedCallback = useRef<any>(null);
	useEffect(() => {
		savedCallback.current = callback;
	}, [callback]);
	useEffect(() => {
		function tick() {
			const { current } = savedCallback;
			if (current) current();
		}
		if (delay) {
			const id = schedule(tick, delay);
			return () => cancel(id);
		}
	}, [...depends, delay, schedule, cancel]);
}

export function useInterval(
	callback: any,
	delay: any,
	depends: unknown[] = [],
) {
	useScheduledCallback(callback, delay, depends, setInterval, clearInterval);
}

export function useTimeout(callback: any, delay: any, depends: unknown[] = []) {
	useScheduledCallback(callback, delay, depends, setTimeout, clearTimeout);
}
