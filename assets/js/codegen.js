/* 代码生成：逐行拼出 M4e C 代码，并返回每条运动指令的行号供联动高亮
   默认选项下的输出与原 V2.9 Pro 完全一致，可用 tests/verify.js 的基线校验 */
(function (global) {
    'use strict';
    const M4E = global.M4E = global.M4E || {};
    const { preTime, turnTime, directionOf, DIR_NAMES, TARGET_NAMES } = M4E.util;

    const C_NL = String.fromCharCode(92, 110); // C 源码里的换行转义，避免在模板里再套一层转义
    const TAB = String.fromCharCode(9);

    const DEFAULT_OPTIONS = { lcd: true, beep: true, sprint: true, estimate: true };

    function generate(ctx) {
        const options = Object.assign({}, DEFAULT_OPTIONS, ctx.options || {});
        const speed = ctx.speed;
        const pre = preTime(speed);
        const turn = turnTime(speed);
        const path = ctx.path;
        const start = ctx.start;
        const end = ctx.end;
        const waypoints = ctx.waypoints || [];
        const initDir = ctx.initDir;
        const estimatedSec = M4E.planner.estimate(path, speed, initDir);

        let code = '';
        let line = 0;
        const steps = [];

        const append = (chunk) => {
            code += chunk;
            for (let i = 0; i < chunk.length; i++) {
                if (chunk[i] === '\n') line++;
            }
        };

        append(`#include "System.h"
#include "M4E_EDU.h"
#include <stdio.h>
#include <stdlib.h>

`);
        append(`int MainBoard = 0;
int BM_data, num, color_shu = 0;

`);
        append(`int PORT1 = 0, PORT2 = 1, PORT3 = 2, PORT4 = 3, PORT5 = 4, NumL = 3;

`);
        append(`int HD0 = ${ctx.hd0}, HD1 = ${ctx.hd1}, HD2 = ${ctx.hd2}, HD3 = 1000, HD4 = 1000;
`);
        append(`int turnLR_5 = 450, turnLR_3 = 200;
`);
        append(`float Sp_1 = 1.00, Sp_2 = 1.00;
`);
        append(`int M0 = -1, M1 = 1, M2 = -1, M3 = 1, Mul = 1, SET_M = 1;

`);
        append(`int main() {
`);
        append(`    RobotInit();
    SuDu_init();
`);
        append(`    Com1_Init(115200);
    Com2_Init(115200);
    Com3_Init(115200);
    Com4_Init(115200);
`);
        append(`    if(MainBoard){SPI_OLED_LED_LOW();}//9341显示屏
    else {SPI_OLED_LED_HIGH();}//9325显示屏

`);

        if (options.lcd) {
            append(`    Printf(LCD,30,40," 预设任务开始 ${C_NL}");
`);
            append(`    Printf(LCD,30,60,"  预设速度为: ${speed}  ${C_NL}");
`);
        }

        append(`    msleep(50);

`);

        // 标记每个路径点的类型，供指令注释区分起点 / 途经点 / 终点
        const pointTypes = new Array(path.length).fill('normal');
        if (start) {
            const index = path.findIndex((point) => point[0] === start[0] && point[1] === start[1]);
            if (index !== -1) pointTypes[index] = 'start';
        }
        waypoints.forEach((waypoint) => {
            const index = path.findIndex((point) => point[0] === waypoint[0] && point[1] === waypoint[1]);
            if (index !== -1) pointTypes[index] = 'waypoint';
        });
        if (end) {
            const index = path.findIndex((point) => point[0] === end[0] && point[1] === end[1]);
            if (index !== -1) pointTypes[index] = 'end';
        }

        let curDir = initDir;
        for (let i = 1; i < path.length; i++) {
            const [pr, pc] = path[i - 1];
            const [cr, cc] = path[i];
            const target = directionOf(cr - pr, cc - pc);
            const diff = (target - curDir + 4) % 4;
            const isAtEdge = (pr === 0 || pr === ctx.rows || pc === 0 || pc === ctx.cols);
            const targetType = i < path.length - 1 ? pointTypes[i] : 'end';
            const targetLabel = TARGET_NAMES[targetType] || TARGET_NAMES.normal;
            const stepLine = line;
            let kind;
            let ms;

            if (diff === 0) {
                kind = 'GT';
                ms = pre + 300;
                append(`    GT(1, ${speed}, ${pre});    // 直行到 ${targetType}
`);
            } else if (diff === 1) {
                kind = 'RT';
                ms = pre + turn;
                append(`    RT(1, ${speed}, ${pre}, ${turn});    // 右转到 ${targetType}
`);
            } else if (diff === 3) {
                kind = 'LT';
                ms = pre + turn;
                append(`    LT(1, ${speed}, ${pre}, ${turn});    // 左转到 ${targetType}
`);
            } else if (isAtEdge) {
                ms = turn * 2;
                if (curDir === 0 || curDir === 2) {
                    kind = 'OL';
                    append(`    OL(2, ${speed}, ${turn});    // 原地左转掉头
`);
                } else {
                    kind = 'OR';
                    append(`    OR(2, ${speed}, ${turn});    // 原地右转掉头
`);
                }
            } else {
                kind = 'OR';
                ms = turn * 2;
                append(`    OR(2, ${speed}, ${turn});    // 原地右转掉头
`);
            }

            steps.push({
                index: steps.length,
                kind,
                line: stepLine,
                ms,
                direction: DIR_NAMES[target],
                target: targetLabel,
                targetType
            });
            curDir = target;
        }

        let stopLine = line;
        append(`    ST(1, ${speed});    // 到达终点停止
`);
        steps.push({
            index: steps.length,
            kind: 'ST',
            line: stopLine,
            ms: 0,
            direction: DIR_NAMES[curDir],
            target: '终点',
            targetType: 'end'
        });

        if (options.sprint) {
            append(`    NYT_Motor(${ctx.motorPort2},${speed}); 
 NYT_Motor(${ctx.motorPort3},${speed}); 
 msleep(${pre});  msleep(187);// 冲刺到达终点停
`);
        }

        append(`${TAB} NYT_Motor_Stop();
`);

        if (options.lcd) {
            append(`    Printf(LCD,63,100,"终点已到达！${C_NL}");
`);
        }
        if (options.beep) {
            append(`    Beep();
`);
        }
        append(`    msleep(1500);
`);
        append(`    SPI_OLED_LED_LOW();
`);
        append(`    msleep(500);
`);
        append(`    SPI_OLED_LED_HIGH();
 `);
        append(`    msleep(500);
`);

        if (options.lcd) {
            append(`    Printf(LCD,5,140,"====== 预设任务已完成! ======${C_NL}");
`);
            append(`    Printf(LCD,5,160,"    预设终点坐标: (%d, %d)${C_NL}", ${path[path.length - 1][0]}, ${path[path.length - 1][1]});
`);
            if (options.estimate) {
                append(`    Printf(LCD,5,180,"    预估耗时: ${estimatedSec} 秒${C_NL}");
`);
            }
            append(`    Printf(LCD,5,200,"=============================${C_NL}");
`);
            append(`    Printf(LCD,5,220,"     *预估耗时仅做参考！*    ${C_NL}");
`);
            append(`    Printf(LCD,5,240,"=============================${C_NL}");
`);
        }

        append(`    msleep(500);
`);

        if (options.beep) {
            append(`    Beep();
    msleep(50);
  Beep();
 msleep(50);
 Beep();
 msleep(50);
 Beep();
  `);
        }
        append(`    msleep(1000);
`);
        if (options.beep) {
            append(`    Beep();
    msleep(50);
  Beep();
 msleep(50);
 Beep();
 msleep(50);
 Beep();
  `);
        }

        append(`    return 0;
}`);

        return { code, steps, estimatedSec };
    }

    M4E.codegen = { generate, DEFAULT_OPTIONS };
})(window);
