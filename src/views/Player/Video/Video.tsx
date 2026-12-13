import Controls from "../Controls";
import Toolbar from "../Toolbar";
import { useMediaUrlRenewal } from "../useMediaUrlRenewal";
import { usePlayerElement } from "../usePlayerElement";
import styles from "./Video.module.css";

export default function Video({
	show,
	metadataPath,
	metadataKey,
	name,
	path,
	renewUrl,
	renewing,
	onLoadError,
	sessionKey,
	color,
	group,
	children,
	elements,
	showDetails: _showDetails,
	isTranscript: _isTranscript,
	...props
}: any) {
	const { ref, playerRef } = usePlayerElement(path);
	const { style, className, ...videoProps } = props;
	const { recovering, onError, clearRecovery } = useMediaUrlRenewal({
		path,
		renewUrl,
		renewing,
		onLoadError,
		sessionKey,
		label: "Video",
	});

	return (
		<div className={styles.root} style={style}>
			<video
				ref={ref}
				className={className ? `${styles.video} ${className}` : styles.video}
				{...videoProps}
				playsInline
				onError={onError}
				onLoadedMetadata={clearRecovery}
				onPlaying={clearRecovery}
			>
				{children}
			</video>
			{elements}
			<div className={styles.controls}>
				{playerRef && (
					<Controls
						playerRef={playerRef}
						color={color}
						metadataPath={metadataPath}
						metadataKey={metadataKey}
						path={path}
						sessionKey={sessionKey}
						show={show}
						sessionName={name}
						groupName={group}
						renewing={renewing || recovering}
						renewUrl={renewUrl}
						variant="video"
					/>
				)}
				{playerRef && (
					<Toolbar
						show={show}
						name={name}
						playerRef={playerRef}
						isVideo={true}
					/>
				)}
			</div>
		</div>
	);
}
