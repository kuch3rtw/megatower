export function StartupScreen({ progress, savedGameReady }: { progress: number | null; savedGameReady: boolean }) {
  const phase = !savedGameReady ? 'Читаем сохранение…'
    : progress === 1 ? 'Подготавливаем сцену…' : 'Загружаем ресурсы…';
  return (
    <div id="startup-screen">
      <div className="startup-panel">
        <div className="startup-title">MEGATOWER <span>// 2099</span></div>
        <p role="status">{phase} {progress !== null && progress < 1 && <span aria-hidden="true">{Math.floor(progress * 100)}%</span>}</p>
        <progress aria-label="Загрузка игры" max={1} value={progress ?? undefined} />
      </div>
    </div>
  );
}
