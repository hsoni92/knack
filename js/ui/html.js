/**
 * Shared Ink + htm binding for zero-build ESM React components.
 */
import React from 'react';
import htm from 'htm';
import {
  Box,
  Text,
  Static,
  Newline,
  Spacer,
  useInput,
  useApp,
  useStdout,
  render,
} from 'ink';

export const html = htm.bind(React.createElement);

export {
  React,
  Box,
  Text,
  Static,
  Newline,
  Spacer,
  useInput,
  useApp,
  useStdout,
  render,
};
