import { useEffect, useRef, useState } from "react";
import { PlayerStore } from "./Store";

export function usePlayerElement(path: string) {
	const ref = useRef<any>(null);
	const [playerRef, setPlayerRef] = useState<any>(null);

	useEffect(() => {
		setPlayerRef(ref.current);
		return () => setPlayerRef(null);
	}, []);

	useEffect(() => {
		PlayerStore.update((state) => {
			state.player = playerRef;
		});
	}, [playerRef]);

	useEffect(() => {
		if (ref.current && path) ref.current.load();
	}, [path]);

	return { ref, playerRef };
}
