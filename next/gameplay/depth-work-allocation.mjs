/** Candidate worker allocation, not active game rules. Each workshop tool still uses two workers and real inputs. */
export function allocateWorkshopWorkers(workers       ,ore       ,timber       ,landFood       ,foodPerWorker       ){
  for(const x of [workers,ore,timber,landFood,foodPerWorker]){
    if(!Number.isSafeInteger(x)||x<0||x>10_000)throw new RangeError('Invalid workshop allocation bound.');
  }
  const runs=Math.min(Math.floor(workers/2),ore,timber);
  const workshopWorkers=runs*2;
  const unused=workers-workshopWorkers;
  // A stalled workshop is not an alternate way to choose full Food focus.
  const foodUnits=runs>0?Math.min(unused*foodPerWorker,landFood):0;
  const fieldWorkers=foodPerWorker>0?Math.ceil(foodUnits/foodPerWorker):0;
  return Object.freeze({runs,workshopWorkers,fieldWorkers,idleWorkers:unused-fieldWorkers,foodUnits});
}
