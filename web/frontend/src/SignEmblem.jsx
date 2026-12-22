import React from "react";

export function SignEmblem({ sign, showImage = true }) {
  return (
    <span className="sign-emblem" aria-hidden="true">
      {showImage && <img src={`/zodiac/${sign.id}.webp`} alt="" width="768" height="768" />}
    </span>
  );
}
