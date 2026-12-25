export function labelWidth(c:CanvasRenderingContext2D, text:string) {
  c.font = '600 12px -apple-system, sans-serif';
  c.textAlign = 'center';
  return c.measureText(text).width + 18;
}

export function paintLabel(c:CanvasRenderingContext2D, x:number, y:number, w:number, text:string, color:string) {
  c.beginPath();
  c.roundRect(x - w / 2, y - 12, w, 24, 7);
  c.fillStyle = '#061521f5';
  c.fill();
  c.strokeStyle = color + 'ad';
  c.lineWidth = 1;
  c.stroke();
  c.fillStyle = color;
  c.fillText(text, x, y + 4);
}
