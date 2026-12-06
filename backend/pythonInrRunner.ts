import { spawn } from 'node:child_process';
import path from 'node:path';
import type { DetectedInrCoin, HundiSummary } from '../src/lib/hundiTypes';

export function runPythonInrCalculation(
  coins: DetectedInrCoin[],
  confidenceThreshold = 0.8
): Promise<HundiSummary> {
  return new Promise((resolve, reject) => {
    const scriptPath = path.resolve(process.cwd(), 'backend/calculate_inr.py');
    const child = spawn('python3', [scriptPath], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });

    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      reject(new Error(`Failed to start Python INR calculator: ${err.message}`));
    });

    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`Python script exited with code ${code}: ${stderr || stdout}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout) as HundiSummary);
      } catch (err) {
        reject(new Error(`Failed to parse Python INR summary: ${(err as Error).message}`));
      }
    });

    child.stdin.write(JSON.stringify({ coins, confidenceThreshold }));
    child.stdin.end();
  });
}
