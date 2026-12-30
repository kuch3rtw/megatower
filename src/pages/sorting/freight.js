import plan from '../shift/sorting/layout.json';

const { intake, belt } = plan.rooms.sorting.fixtures;
const [start, , row] = intake;
const [, end] = belt;
const { height, scanner, scanTravel, dropDepth, junction, district, exception } = plan.line;
const [turn, entry, , receiver] = exception;
export const vaultEntry = entry;
export const channel = plan.line.channel;
const { level:low, shutterOffset } = channel;
const raised = .7;
const intakeOpen = .73, intakeClosed = .24;
const toReceiver = [[end, row], turn, receiver];
const local = [[end, row], junction, district];
export const reader = [scanner,row];
export const pickup = [Math.ceil(scanner),row];
export const scanEnd = .85, pickupStart = 1.55;
export const deliveryTime = { scanner: pickupStart + .49, vault: 10.8, district: 10.25 };

function slide(t, from, to, a, b) {
  if (t <= from) return a;
  if (t >= to) return b;
  const p = (t - from) / (to - from);
  return a + (b - a) * p * p * (3 - 2 * p);
}

function along(route, progress) {
  const lengths = route.slice(1).map(([x,y], i) => Math.hypot(x-route[i][0], y-route[i][1]));
  let d = progress * lengths.reduce((a,b) => a+b, 0);
  for (const [i, length] of lengths.entries()) {
    if (d <= length) return route[i].map((v,j) => v + (route[i+1][j]-v)*d/length);
    d -= length;
  }
  return route.at(-1);
}

// Read the existing inspection clocks so pause, retry and interception stay in sync.
function scannerHead(job, elapsed, regular) {
  if (regular >= 0) return regular >= 4.1 && regular < 5.38 ? 'opticsPass' : 'optics';
  if (job === 'incoming' && elapsed >= 4.1) {
    return elapsed < 4.23 || (elapsed >= 4.32 && elapsed < 4.45) ? 'opticsReject' : 'optics';
  }
  if (job === 'hold' || (job === 'transfer' && elapsed < scanEnd)) return 'opticsReject';
  return 'optics';
}

// Sample the mission clocks once. The receiver mesh origin is 1 cm above its deck.
export function freightFrame(job, branch, elapsed, regular) {
  const normal = regular >= 0;
  const feed = normal ? regular : job === 'incoming' ? elapsed : Infinity;
  const t = normal ? regular - 4.1 : job === 'transfer' ? elapsed : 0;
  const intercept = job === 'transfer' && branch === 'scanner';
  const moving = normal || (job === 'transfer' && !intercept);
  const carrier = feed < 2.4 ? slide(feed,.35,1.3,.09,height) : slide(feed,2.4,3.05,height,.09);
  const transfer = !moving ? height : t < 3.55 ? slide(t,1.94,2.56,height,low) : slide(t,3.55,4.28,low,height);
  const lift = !moving || normal ? raised : t < 10.17
    ? slide(t,7.7,9.15,raised,low) : slide(t,10.17,deliveryTime.vault,low,raised);
  // The pickup guard only opens for Ren's scanner command. It closes before the next load.
  const access = intercept ? slide(t,.35,scanEnd,0,1)
    : normal && branch === 'scanner' ? slide(regular,0,.52,1,0) : 0;
  // The reader sweeps once and parks before the parcel leaves the inspection bay.
  const scan = feed < 3.65 ? slide(feed,3.13,3.65,-1,1) : slide(feed,3.65,4.1,1,-1);
  const dock = regular < 11 ? slide(regular,9.47,deliveryTime.district,low,low-dropDepth)
    : slide(regular,11,11.86,low-dropDepth,low);
  const opening = feed < 3.08 ? slide(feed,0,.35,intakeClosed,intakeOpen)
    : slide(feed,3.08,3.45,intakeOpen,intakeClosed);
  const frame = {
    portOpen: 0,
    cover: [pickup[0],row+.55,height+access*.77],
    farLeaf: [start,row-opening,height], nearLeaf: [start,row+opening,height],
    retracted: opening === intakeOpen, showCarrier: opening > intakeClosed,
    carrier: [start,row,carrier], transfer: [end,row,transfer], riser: [...receiver,lift+.01],
    target: job === 'vault' ? [...receiver,raised] : null, carton: null,
    head: scannerHead(job,elapsed,regular),
    optics: [scanner+scan*scanTravel,row,height],
    dispatch: [...district,dock]
  };
  if (intercept) {
    frame.target = [slide(t,scanEnd,pickupStart,scanner,pickup[0]),row,height];
    return frame;
  }
  if (normal ? regular >= deliveryTime.district : !moving && job !== 'incoming' && job !== 'hold') return frame;

  let pose;
  if (feed < 3.6) {
    pose = [slide(feed,1.3,3.6,start,scanner),row,feed < 1.3 ? carrier : height];
  } else if (t <= 2.56) {
    pose = [slide(t,0,1.94,scanner,end),row,transfer];
  } else if (normal) {
    // Brake over the last rollers, then descend with the platform.
    const u = Math.min(1,(t-2.56)/(5.24-2.56));
    const distance = u < .9 ? u : .95-5*(1-u)**2;
    pose = [...along(local,distance/.95),dock];
  } else {
    // One uninterrupted run through the side port, even when the camera changes rooms.
    const progress = Math.min(1,(t-2.56)/(10.17-2.56));
    const [x,y] = along(toReceiver,progress);
    // Drive both leaves by the case position, independently of camera and pedestrian door.
    if (y === entry[1]) {
      const distance = Math.abs(x-entry[0]-shutterOffset);
      frame.portOpen = slide(distance,.73,1.77,1,0);
    }
    pose = [x,y,t < 10.17 ? low : lift];
  }
  if (normal) frame.carton = pose;
  else frame.target = pose;
  return frame;
}
