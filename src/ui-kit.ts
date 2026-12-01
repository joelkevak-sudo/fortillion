// Static preview of the art-pass UI pieces (prompt card, timer, input, toasts).
import "./style.css";
import "./backdrop";

const bar = document.querySelector<HTMLSpanElement>("#timer > span")!;
const timer = document.getElementById("timer")!;
const secs = document.getElementById("secs")!;
let left = 25;
setInterval(() => {
  left = left <= 0 ? 25 : left - 1;
  bar.style.width = `calc(${(left / 25) * 100}% - 4px)`;
  timer.classList.toggle("low", left <= 5);
  secs.textContent = `${left}`;
  secs.classList.toggle("low", left <= 5);
}, 1000);
